// Лайк комментария: POST /api/guestbook/like { id, on } -> { likes }. Один лайк с одного IP, on=false убирает.
import type { APIRoute } from 'astro';
import { ipHash, readJson, fail, UploadError } from '../../../lib/upload';
import { setLike } from '../../../lib/guestbook';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await readJson(request);
    const likes = await setLike(String(body?.id ?? ''), await ipHash(request), body?.on !== false);
    if (likes === null) throw new UploadError(404, 'gone');
    return Response.json({ ok: true, likes });
  } catch (err) {
    return fail(err);
  }
};
