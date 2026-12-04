// Отметки на странице /countries
//   GET  /api/countries                       -> { ok, marks }
//   POST /api/countries  (Authorization: Bearer <IKEA_TOKEN>, ключ общий с ИКЕА)
//        { check: true }                      -> проверить ключ
//        { a: 'CA', m: 'v' | 'l' | 'w' | null } -> поставить / снять отметку
import type { APIRoute } from 'astro';
import { json, error } from '../../lib/http';
import { checkToken } from '../../lib/ikea';
import { getCountryMarks, saveCountryMarks, isCountry, isMark } from '../../lib/countries';

export const prerender = false;

export const GET: APIRoute = async () =>
  json({ ok: true, marks: await getCountryMarks() }, { headers: { 'cache-control': 'no-store' } });

export const POST: APIRoute = async ({ request }) => {
  if (!checkToken(request.headers.get('authorization'))) {
    await new Promise((r) => setTimeout(r, 800));
    return error(401, 'bad key');
  }
  let body: { check?: boolean; a?: unknown; m?: unknown };
  try {
    body = await request.json();
  } catch {
    return error(400, 'bad json');
  }
  if (body.check) return json({ ok: true });
  if (!isCountry(body.a)) return error(400, 'unknown country');
  if (body.m !== null && !isMark(body.m)) return error(400, 'bad mark');

  const marks = await getCountryMarks(true);
  if (body.m === null) delete marks[body.a];
  else marks[body.a] = body.m;
  await saveCountryMarks(marks);
  return json({ ok: true, mark: marks[body.a] ?? null });
};
