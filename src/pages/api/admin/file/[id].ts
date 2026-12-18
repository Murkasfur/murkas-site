// Превью любого файла для админки, в каком бы статусе он ни был (ждёт, отклонён).
// Доступ проверяет src/middleware.ts (Cloudflare Access), кэш только в браузере.
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

export const prerender = false;

export const GET: APIRoute = async ({ params }) => {
  const id = params.id ?? '';
  if (!/^[a-z0-9]{6,20}$/.test(id)) return new Response('Not found', { status: 404 });
  const row = await env.DB.prepare(`SELECT r2_key, mime FROM media WHERE id = ?`).bind(id).first<{ r2_key: string | null; mime: string | null }>();
  if (!row?.r2_key) return new Response('Not found', { status: 404 });
  const obj = await env.MEDIA.get(row.r2_key);
  if (!obj) return new Response('Not found', { status: 404 });
  const h = new Headers();
  obj.writeHttpMetadata(h);
  if (!h.has('content-type') && row.mime) h.set('content-type', row.mime);
  h.set('cache-control', 'private, max-age=600');
  h.set('x-content-type-options', 'nosniff');
  return new Response(obj.body, { headers: h });
};
