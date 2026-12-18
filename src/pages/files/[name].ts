// Файлы для скачивания (резюме PDF): GET /files/<имя>.pdf, лежат в R2 files/
// Загружаются в админке: Портфолио -> Резюме.
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

export const prerender = false;

export const GET: APIRoute = async ({ params }) => {
  const name = params.name ?? '';
  if (!/^[a-z0-9-]{1,60}\.pdf$/.test(name)) return new Response('Not found', { status: 404 });
  const obj = await env.MEDIA.get(`files/${name}`);
  if (!obj) return new Response('Not found', { status: 404 });
  const h = new Headers();
  obj.writeHttpMetadata(h);
  h.set('content-type', 'application/pdf');
  h.set('cache-control', 'public, max-age=300');
  h.set('etag', obj.httpEtag);
  return new Response(obj.body, { headers: h });
};
