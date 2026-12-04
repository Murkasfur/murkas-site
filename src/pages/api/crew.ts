// Экипаж на странице /crew
//   GET  /api/crew                          -> { ok, crew }
//   POST /api/crew  (Authorization: Bearer <IKEA_TOKEN>, ключ общий с ИКЕА)
//        { check: true }                    -> проверить ключ
//        { op: 'put', member }              -> добавить (без id) или изменить
//        { op: 'del', id }                  -> списать на землю
// Если новый пост уже занят, прошлый хозяин поста остаётся без поста (только в списке).
import type { APIRoute } from 'astro';
import { json, error } from '../../lib/http';
import { checkToken } from '../../lib/ikea';
import { getCrew, saveCrew } from '../../lib/crew';
import { cleanMember, MAX_CREW } from '../../lib/crew-view';

export const prerender = false;

export const GET: APIRoute = async () =>
  json({ ok: true, crew: await getCrew() }, { headers: { 'cache-control': 'no-store' } });

export const POST: APIRoute = async ({ request }) => {
  if (!checkToken(request.headers.get('authorization'))) {
    await new Promise((r) => setTimeout(r, 800));
    return error(401, 'bad key');
  }
  let body: { check?: boolean; op?: string; member?: unknown; id?: unknown };
  try {
    body = await request.json();
  } catch {
    return error(400, 'bad json');
  }
  if (body.check) return json({ ok: true });

  const crew = await getCrew(true);

  if (body.op === 'put') {
    const m = cleanMember(body.member);
    if (!m) return error(400, 'bad member');
    if (m.post) for (const o of crew) if (o.post === m.post && o.id !== m.id) delete o.post;
    const at = m.id ? crew.findIndex((x) => x.id === m.id) : -1;
    if (at >= 0) crew[at] = m;
    else {
      if (crew.length >= MAX_CREW) return error(400, 'crew is full');
      m.id = crypto.randomUUID().slice(0, 8);
      crew.push(m);
    }
  } else if (body.op === 'del') {
    const at = crew.findIndex((x) => x.id === body.id);
    if (at < 0) return error(404, 'not found');
    crew.splice(at, 1);
  } else return error(400, 'bad op');

  await saveCrew(crew);
  return json({ ok: true, crew });
};
