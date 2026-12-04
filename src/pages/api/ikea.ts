// Отметки на странице /ikea
//   GET  /api/ikea                       -> { ok, marks }
//   POST /api/ikea  (Authorization: Bearer <IKEA_TOKEN>)
//        { check: true }                 -> проверить ключ
//        { id, s: 'v' | 'w' | null, d? } -> поставить / снять отметку
import type { APIRoute } from 'astro';
import { json, error } from '../../lib/http';
import { getMarks, saveMarks, checkToken, isStoreId } from '../../lib/ikea';

export const prerender = false;

export const GET: APIRoute = async () => json({ ok: true, marks: await getMarks() }, { headers: { 'cache-control': 'no-store' } });

export const POST: APIRoute = async ({ request }) => {
  if (!checkToken(request.headers.get('authorization'))) {
    // Небольшая пауза, чтобы ключ не подбирали очередью запросов
    await new Promise((r) => setTimeout(r, 800));
    return error(401, 'bad key');
  }
  let body: { check?: boolean; id?: unknown; s?: unknown; d?: unknown };
  try {
    body = await request.json();
  } catch {
    return error(400, 'bad json');
  }
  if (body.check) return json({ ok: true });
  if (!isStoreId(body.id)) return error(400, 'unknown store');
  if (body.s !== 'v' && body.s !== 'w' && body.s !== null) return error(400, 'bad status');
  if (body.d !== undefined && body.d !== null && (typeof body.d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(body.d))) {
    return error(400, 'bad date');
  }

  const marks = await getMarks(true);
  if (body.s === null) delete marks[body.id];
  else marks[body.id] = body.s === 'v' && body.d ? { s: 'v', d: body.d as string } : { s: body.s };
  await saveMarks(marks);
  return json({ ok: true, mark: marks[body.id] ?? null });
};
