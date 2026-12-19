// Точка входа воркера сайта: обычные запросы отдаёт Astro, а cron (wrangler.jsonc → triggers)
// выкладывает запланированные посты и раз в час забирает просмотры из Telegram.
import server from '@astrojs/cloudflare/entrypoints/server';
import { publishScheduled, syncTelegramViews } from './lib/admin/cron';
import { processInbox } from './lib/admin/tgsync';

export default {
  fetch: server.fetch,
  async scheduled(controller: ScheduledController, _env: unknown, ctx: ExecutionContext) {
    ctx.waitUntil(
      (async () => {
        await publishScheduled().catch((err) => console.error('scheduled posts', err));
        // остатки очереди постов из Telegram, если фоновый разбор не успел
        await processInbox(30_000).catch((err) => console.error('tg inbox', err));
        // раз в час, в начале часа
        if (new Date(controller.scheduledTime).getUTCMinutes() < 5) await syncTelegramViews().catch((err) => console.error('tg views', err));
      })(),
    );
  },
} satisfies ExportedHandler;
