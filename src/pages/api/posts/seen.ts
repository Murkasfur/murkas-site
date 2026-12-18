// Просмотры постов: лента шлёт id постов, которые пробыли на экране секунду.
import type { APIRoute } from 'astro';
import { countViews, isBot } from '../../../lib/posts';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  if (isBot(request.headers.get('user-agent'))) return new Response(null, { status: 204 });
  try {
    const body = (await request.json()) as { ids?: unknown };
    if (Array.isArray(body.ids)) await countViews(body.ids.map(String));
  } catch {
    /* мусор - молча игнорируем */
  }
  return new Response(null, { status: 204 });
};
