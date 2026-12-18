// Опубликованные фото и арты, картинки и видео постов: GET /media/<id>.<ext>
// Лежат в R2 под media/ (туда попадает только принятое модератором).
//   ?w=400|800|1600 - уменьшенная копия в WebP (через Cloudflare Images; первые 5000 разных в месяц бесплатно)
//   без ?w          - оригинал (кнопка «Скачать»)
// Ответ кэшируется в Cloudflare, поэтому каждая картинка уменьшается и читается из R2 один раз.
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

export const prerender = false;

const WIDTHS = [400, 800, 1600];
type Images = {
  input(s: ReadableStream): { transform(o: object): { output(o: object): Promise<{ response(): Response }> } };
};

/** Видео постов: отдаём кусками (Range), иначе Safari и перемотка не работают */
async function video(path: string, request: Request) {
  const range = request.headers.get('range');
  const m = range ? /^bytes=(\d*)-(\d*)$/.exec(range) : null;
  const head = await env.MEDIA.head(`media/${path}`);
  if (!head) return new Response('Not found', { status: 404 });
  const size = head.size;
  const h = new Headers({ 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=31536000, immutable', etag: head.httpEtag });
  head.writeHttpMetadata(h);
  if (!m || (!m[1] && !m[2])) {
    const obj = await env.MEDIA.get(`media/${path}`);
    if (!obj) return new Response('Not found', { status: 404 });
    h.set('content-length', String(size));
    return new Response(obj.body, { headers: h });
  }
  let start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  let end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
  const obj = await env.MEDIA.get(`media/${path}`, { range: { offset: start, length: end - start + 1 } });
  if (!obj) return new Response('Not found', { status: 404 });
  h.set('content-range', `bytes ${start}-${end}/${size}`);
  h.set('content-length', String(end - start + 1));
  return new Response(obj.body, { status: 206, headers: h });
}

export const GET: APIRoute = async ({ params, url, request }) => {
  const path = params.path ?? '';
  if (/^[a-z0-9]{6,20}\.(mp4|mov|webm)$/.test(path)) return video(path, request);
  if (!/^[a-z0-9]{6,20}\.(jpg|png|webp|gif)$/.test(path)) return new Response('Not found', { status: 404 });
  const w = WIDTHS.includes(Number(url.searchParams.get('w'))) && !path.endsWith('.gif') ? Number(url.searchParams.get('w')) : 0;

  // ключ кэша без лишних параметров, чтобы ?w=123 и прочий мусор не плодили копии
  const key = new Request(`${url.origin}/media/${path}${w ? `?w=${w}` : ''}`);
  const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  const hit = await cache?.match(key).catch(() => undefined);
  if (hit) return hit;

  const obj = await env.MEDIA.get(`media/${path}`);
  if (!obj) return new Response('Not found', { status: 404, headers: { 'cache-control': 'public, max-age=60' } });

  let res: Response | null = null;
  const images = (env as unknown as { IMAGES?: Images }).IMAGES;
  if (w && images) {
    try {
      const out = await images.input(obj.body).transform({ width: w, fit: 'scale-down' }).output({ format: 'image/webp', quality: 82 });
      const r = out.response();
      res = new Response(r.body, { headers: { 'content-type': 'image/webp' } });
    } catch (err) {
      console.error('resize failed, serving original', err);
    }
  }
  if (!res) {
    // если уменьшить не вышло, тело уже прочитано - берём файл заново
    const orig = w && images ? await env.MEDIA.get(`media/${path}`) : obj;
    if (!orig) return new Response('Not found', { status: 404 });
    const h = new Headers();
    orig.writeHttpMetadata(h);
    res = new Response(orig.body, { headers: h });
  }
  res.headers.set('cache-control', 'public, max-age=31536000, immutable');
  res.headers.set('etag', `${obj.httpEtag}${w ? `-w${w}` : ''}`);
  await cache?.put(key, res.clone()).catch(() => {});
  return res;
};
