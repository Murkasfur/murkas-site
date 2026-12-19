// Фоновые задачи сайта по расписанию (cron воркера, см. src/worker.ts и wrangler.jsonc):
//  - каждые 5 минут: выложить запланированные посты
//  - раз в час: забрать просмотры постов из публичной ленты Telegram-канала (t.me/s/канал)
import { env } from 'cloudflare:workers';
import { getPost, publish, loadConfig } from './studio';

/** Черновики, у которых подошло время, - публикуем как по кнопке «Опубликовать» */
export async function publishScheduled() {
  const { results } = await env.DB.prepare(
    `SELECT id FROM posts WHERE status = 'draft' AND scheduled_at IS NOT NULL AND scheduled_at <= strftime('%Y-%m-%dT%H:%M:%SZ', 'now') LIMIT 5`,
  ).all<{ id: string }>();
  if (!results.length) return 0;
  const cfg = await loadConfig();
  for (const { id } of results) {
    // снимаем отметку заранее: если что-то упадёт, пост не будет выкладываться по кругу
    await env.DB.prepare(`UPDATE posts SET scheduled_at = NULL WHERE id = ?`).bind(id).run();
    const full = await getPost(id);
    if (full && (full.post.text_ru || full.post.text_en || full.media.length)) await publish(cfg, full);
  }
  return results.length;
}

/** «1.2K» -> 1200 */
const num = (s: string) => {
  const m = s.trim().replace(',', '.').match(/^([\d.]+)\s*([KM]?)$/i);
  if (!m) return null;
  return Math.round(Number(m[1]) * (m[2].toUpperCase() === 'K' ? 1e3 : m[2].toUpperCase() === 'M' ? 1e6 : 1));
};

/** Просмотры из публичной ленты канала. Работает, только если у канала есть @username */
export async function syncTelegramViews() {
  const cfg = await loadConfig();
  const name = cfg.tgChannel.trim().replace(/^@/, '').replace(/^https?:\/\/t\.me\//, '').split('/')[0];
  if (!/^[A-Za-z][\w]{3,}$/.test(name)) return 0;
  // посты и их номера сообщений в канале: выложенные из Студии и импортированные
  const { results } = await env.DB.prepare(
    `SELECT p.id, coalesce(t.url, p.source_url) AS url FROM posts p
     LEFT JOIN post_targets t ON t.post_id = p.id AND t.platform = 'telegram' AND t.status = 'done'
     WHERE coalesce(t.url, p.source_url) LIKE ?`,
  ).bind(`%t.me/${name}/%`).all<{ id: string; url: string }>();
  const byMsg = new Map<number, string>();
  for (const r of results) {
    const m = r.url.match(/\/(\d+)(?:\?.*)?$/);
    if (m) byMsg.set(Number(m[1]), r.id);
  }
  if (!byMsg.size) return 0;
  const views = new Map<string, number>();
  let before = '';
  // лента отдаёт ~20 сообщений за раз; листаем назад до 10 страниц или до самого старого нашего поста
  const oldest = Math.min(...byMsg.keys());
  for (let page = 0; page < 10; page++) {
    const res = await fetch(`https://t.me/s/${name}${before}`, { headers: { 'user-agent': 'Mozilla/5.0 (murkas.net views sync)' } });
    if (!res.ok) break;
    const html = await res.text();
    const ids: number[] = [];
    for (const block of html.split('tgme_widget_message_wrap').slice(1)) {
      const id = Number(block.match(new RegExp(`data-post="${name}/(\\d+)"`, 'i'))?.[1]);
      const v = block.match(/tgme_widget_message_views">([^<]+)</)?.[1];
      if (!id) continue;
      ids.push(id);
      const post = byMsg.get(id);
      const n = v ? num(v) : null;
      if (post && n != null) views.set(post, Math.max(views.get(post) ?? 0, n));
    }
    if (!ids.length || Math.min(...ids) <= oldest) break;
    before = `?before=${Math.min(...ids)}`;
  }
  if (views.size) await env.DB.batch([...views].map(([id, n]) => env.DB.prepare(`UPDATE posts SET tg_views = ? WHERE id = ?`).bind(n, id)));
  return views.size;
}
