// Просмотры комментариев: POST /api/guestbook/view { ids }. Браузер шлёт каждый комментарий один раз.
import type { APIRoute } from 'astro';
import { readJson, fail } from '../../../lib/upload';
import { addViews } from '../../../lib/guestbook';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await readJson(request);
    await addViews(Array.isArray(body?.ids) ? body.ids : []);
    return Response.json({ ok: true });
  } catch (err) {
    return fail(err);
  }
};
