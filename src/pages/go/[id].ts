// murkas.net/go/<id> -> куда ведёт ссылка. Переход считается (страна, устройство, откуда), IP не храним.
import type { APIRoute } from 'astro';
import { follow, LINK_ID } from '../../lib/links';

export const prerender = false;

export const GET: APIRoute = async ({ params, request }) => {
  const id = (params.id ?? '').toLowerCase();
  const to = LINK_ID.test(id) ? await follow(id, request) : null;
  if (!to) return new Response(null, { status: 302, headers: { location: '/', 'cache-control': 'no-store' } });
  return new Response(null, { status: 302, headers: { location: to, 'cache-control': 'no-store', 'referrer-policy': 'unsafe-url' } });
};
