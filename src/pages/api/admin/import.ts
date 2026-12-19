// Приёмник импорта (страница /admin/posts/import шлёт по одному посту или файлу).
// Доступ - как у всей админки: Cloudflare Access в middleware.
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { importOne, setInfo, cleanupAuthors } from '../../../lib/admin/importer';
import { addMedia, translate, loadConfig, getPost } from '../../../lib/admin/studio';

export const prerender = false;
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });

export const POST: APIRoute = async ({ request }) => {
  try {
    if ((request.headers.get('content-type') ?? '').startsWith('multipart/')) {
      // файл к уже созданному посту
      const f = await request.formData();
      const id = String(f.get('post') ?? '');
      const file = f.get('file');
      if (!(file instanceof File) || !(await getPost(id))) return json({ error: 'нет поста или файла' }, 400);
      const r = await addMedia(id, [file]);
      return json({ added: r.added, error: r.errors[0] ?? null });
    }
    const b = (await request.json()) as Record<string, unknown>;
    if (b.op === 'post') {
      const source = b.source === 'tiktok' ? 'tiktok' : 'telegram';
      const url = String(b.url ?? '');
      const date = Number(b.date);
      if (!/^https:\/\/(t\.me|www\.tiktok\.com)\//.test(url) || !Number.isFinite(date)) return json({ error: 'плохие данные' }, 400);
      return json(await importOne({ source, url, date, text: String(b.text ?? '').slice(0, 8000), author: String(b.author ?? ''), fromId: String(b.fromId ?? ''), fwd: String(b.fwd ?? ''), fwdId: String(b.fwdId ?? ''), channel: String(b.channel ?? '') }));
    }
    if (b.op === 'done') {
      const source = b.source === 'tiktok' ? 'tiktok' : 'telegram';
      if (source === 'telegram') await cleanupAuthors();
      await setInfo(source, { at: new Date().toISOString(), file: String(b.file ?? '').slice(0, 80), posts: Number(b.posts) || 0, photos: Number(b.photos) || 0, videos: Number(b.videos) || 0 });
      return json({ ok: true });
    }
    if (b.op === 'translate' || b.op === 'show') {
      const id = String(b.id ?? '');
      const full = await getPost(id);
      if (!full) return json({ error: 'нет поста' }, 404);
      const p = full.post;
      if (b.op === 'translate' && (p.text_ru || p.text_en) && !(p.lang === 'ru' ? p.text_en : p.text_ru)) {
        const out = await translate(await loadConfig(), p);
        await env.DB.prepare(`UPDATE posts SET ${p.lang === 'ru' ? 'text_en' : 'text_ru'} = ?, tr_stale = 0 WHERE id = ?`).bind(out, id).run();
      }
      if (b.op === 'show') await env.DB.prepare(`UPDATE posts SET status = 'published' WHERE id = ?`).bind(id).run();
      return json({ ok: true });
    }
    return json({ error: 'неизвестная операция' }, 400);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : String(err) }, 500);
  }
};
