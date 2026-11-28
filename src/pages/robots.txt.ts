// robots.txt для любого домена сайта: GET /robots.txt
// Закрывает админку и API, а ссылка на карту сайта ведёт на этот же домен
// (murkas.net и portfolio.murkas.net получают каждый свою).
import type { APIRoute } from 'astro';

export const prerender = false;

export const GET: APIRoute = ({ url }) =>
  new Response(
    [
      'User-agent: *',
      'Disallow: /admin',
      'Disallow: /ru/admin',
      'Disallow: /api/',
      'Allow: /',
      '',
      `Sitemap: ${url.origin}/sitemap.xml`,
      '',
    ].join('\n'),
    { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } },
  );
