// Гостевая книга на стороне сайта: чтение ленты и новая запись.
import { env } from 'cloudflare:workers';
import { ENV, UploadError } from './upload';
import { shortId } from './media-core';
import { GB, GB_KEY, cleanText, gbIcon, mergeGbConfig, type GbConfig, type GbEntry } from './guestbook-core';

const COLS = 'id, name, text, icon, lang, status, reply, created_at';

export async function getGbConfig(fresh = false): Promise<GbConfig> {
  return mergeGbConfig(await env.SETTINGS.get(GB_KEY, fresh ? { type: 'json' } : { type: 'json', cacheTtl: 60 }));
}

/** Лента: новые сверху. admin = вместе со скрытыми и крупнее страницами */
export async function listEntries(page: number, admin = false): Promise<{ entries: GbEntry[]; more: boolean }> {
  const size = admin ? GB.adminPage : GB.page;
  const { results } = await env.DB.prepare(
    `SELECT ${COLS} FROM guestbook ${admin ? '' : `WHERE status = 'visible'`} ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?`,
  ).bind(size + 1, page * size).all<GbEntry>();
  return { entries: results.slice(0, size).map((e) => ({ ...e, icon: gbIcon(e.icon) })), more: results.length > size };
}

/** Проверка полей до капчи: пустое и слишком длинное не тратит токен Turnstile */
export function parseEntry(raw: Record<string, unknown>) {
  const name = cleanText(raw.name, false);
  const text = cleanText(raw.text, true);
  if (!name || !text) throw new UploadError(400, 'fields');
  if (name.length > GB.name || text.length > GB.text) throw new UploadError(400, 'long');
  return { name, text, icon: gbIcon(raw.icon), lang: raw.lang === 'ru' ? 'ru' : 'en' };
}

export async function addEntry(e: ReturnType<typeof parseEntry>, ip: string): Promise<GbEntry> {
  const n = await env.DB.prepare(
    `SELECT coalesce(sum(ip_hash = ?1 AND created_at > datetime('now', '-10 minutes')), 0) AS recent,
            coalesce(sum(ip_hash = ?1), 0) AS day,
            coalesce(sum(created_at > datetime('now', '-1 hour')), 0) AS hour,
            coalesce(sum(ip_hash = ?1 AND text = ?2), 0) AS same
     FROM guestbook WHERE created_at > datetime('now', '-1 day')`,
  ).bind(ip, e.text).first<{ recent: number; day: number; hour: number; same: number }>();
  if (n?.same) throw new UploadError(409, 'duplicate');
  if (n && (n.recent >= GB.perTenMin || n.day >= GB.perDay || n.hour >= GB.perHourAll)) throw new UploadError(429, 'limit');

  const row = await env.DB.prepare(
    `INSERT INTO guestbook (id, name, text, icon, lang, ip_hash) VALUES (?, ?, ?, ?, ?, ?) RETURNING ${COLS}`,
  ).bind(shortId(10), e.name, e.text, e.icon, e.lang, ip).first<GbEntry>();
  return row!;
}

/** Уведомление в Telegram. Бот не ответил - запись всё равно уже на сайте */
export async function notifyEntry(id: string) {
  try {
    if ((await getGbConfig()).notify) await ENV.BOT?.notifyGuestbook(id);
  } catch (err) {
    console.error('notifyGuestbook failed', err);
  }
}
