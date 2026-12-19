// Вебхук бота Студии: новые и изменённые посты канала. Telegram подписывает запрос секретом,
// чужие запросы отбрасываются. Разбор - через несколько секунд в фоне (см. lib/admin/tgsync.ts).
import type { APIRoute } from 'astro';
import { waitUntil } from 'cloudflare:workers';
import { enqueue, hookSecret, processInbox } from '../../../lib/admin/tgsync';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  if (request.headers.get('x-telegram-bot-api-secret-token') !== (await hookSecret())) return new Response('nope', { status: 403 });
  let u: { update_id?: number };
  try {
    u = await request.json();
  } catch {
    return new Response('ok');
  }
  if (typeof u.update_id !== 'number') return new Response('ok');
  await enqueue(u as { update_id: number });
  waitUntil(
    (async () => {
      await scheduler.wait(6000);
      await processInbox(5000);
    })().catch((err) => console.error('tg hook', err)),
  );
  return new Response('ok');
};
