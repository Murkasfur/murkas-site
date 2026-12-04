// Чемоданы на странице /wishlist
//   GET  /api/wishlist                          -> { ok, items }
//   POST /api/wishlist  (Authorization: Bearer <IKEA_TOKEN>, ключ общий с ИКЕА)
//        { check: true }                        -> проверить ключ
//        { op: 'put', item }                    -> добавить (без id) или изменить
//        { op: 'del', id }                      -> убрать с ленты
//        { op: 'move', id, dir: -1 | 1 }        -> подвинуть по ленте
import type { APIRoute } from 'astro';
import { json, error } from '../../lib/http';
import { checkToken } from '../../lib/ikea';
import { getWishes, saveWishes } from '../../lib/wishlist';
import { cleanItem, MAX_ITEMS } from '../../lib/wishlist-view';

export const prerender = false;

export const GET: APIRoute = async () =>
  json({ ok: true, items: await getWishes() }, { headers: { 'cache-control': 'no-store' } });

export const POST: APIRoute = async ({ request }) => {
  if (!checkToken(request.headers.get('authorization'))) {
    await new Promise((r) => setTimeout(r, 800));
    return error(401, 'bad key');
  }
  let body: { check?: boolean; op?: string; item?: unknown; id?: unknown; dir?: unknown };
  try {
    body = await request.json();
  } catch {
    return error(400, 'bad json');
  }
  if (body.check) return json({ ok: true });

  const items = await getWishes(true);

  if (body.op === 'put') {
    const item = cleanItem(body.item);
    if (!item) return error(400, 'bad item');
    const at = item.id ? items.findIndex((x) => x.id === item.id) : -1;
    if (at >= 0) items[at] = item;
    else {
      if (items.length >= MAX_ITEMS) return error(400, 'belt is full');
      item.id = crypto.randomUUID().slice(0, 8);
      items.push(item);
    }
  } else if (body.op === 'del' || body.op === 'move') {
    const at = items.findIndex((x) => x.id === body.id);
    if (at < 0) return error(404, 'not found');
    if (body.op === 'del') items.splice(at, 1);
    else {
      const to = at + (body.dir === -1 ? -1 : 1);
      if (to >= 0 && to < items.length) [items[at], items[to]] = [items[to], items[at]];
    }
  } else return error(400, 'bad op');

  await saveWishes(items);
  return json({ ok: true, items });
};
