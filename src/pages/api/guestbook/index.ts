// Новая запись в гостевой книге: POST /api/guestbook
// { name, text, icon, lang, parent?, token (Turnstile) } -> { entry }. Запись сразу видна на сайте.
import type { APIRoute } from 'astro';
import { ipHash, readJson, verifyTurnstile, fail, UploadError } from '../../../lib/upload';
import { addEntry, getGbConfig, notifyEntry, parseEntry } from '../../../lib/guestbook';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await readJson(request);
    const e = parseEntry(body ?? {});
    if (!(await getGbConfig()).open) throw new UploadError(403, 'closed');
    await verifyTurnstile(String(body.token ?? ''), request);
    const entry = await addEntry(e, await ipHash(request));
    await notifyEntry(entry.id);
    return Response.json({ ok: true, entry: { id: entry.id, name: entry.name, text: entry.text, icon: entry.icon, parent_id: entry.parent_id } });
  } catch (err) {
    return fail(err);
  }
};
