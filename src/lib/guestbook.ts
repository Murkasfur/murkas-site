// Гостевая книга на стороне сайта: чтение ленты и новая запись.
import { env } from 'cloudflare:workers';
import { ENV, UploadError } from './upload';
import { shortId } from './media-core';
import { GB, GB_KEY, cleanText, gbIcon, mergeGbConfig, type GbConfig, type GbEntry, type GbThread } from './guestbook-core';

const COLS = 'id, name, text, icon, lang, status, reply, created_at, parent_id, likes, views';
const ORDER = 'ORDER BY created_at DESC, rowid DESC';
const withIcon = <T extends GbEntry>(e: T): T => ({ ...e, icon: gbIcon(e.icon) });

export async function getGbConfig(fresh = false): Promise<GbConfig> {
  return mergeGbConfig(await env.SETTINGS.get(GB_KEY, fresh ? { type: 'json' } : { type: 'json', cacheTtl: 60 }));
}

/** Админка: всё подряд, вместе со скрытыми и ответами */
export async function listEntries(page: number): Promise<{ entries: (GbEntry & { parent_name: string | null })[]; more: boolean }> {
  const size = GB.adminPage;
  const { results } = await env.DB.prepare(
    `SELECT ${COLS}, (SELECT p.name FROM guestbook p WHERE p.id = g.parent_id) AS parent_name FROM guestbook g ${ORDER} LIMIT ? OFFSET ?`,
  ).bind(size + 1, page * size).all<GbEntry & { parent_name: string | null }>();
  return { entries: results.slice(0, size).map(withIcon), more: results.length > size };
}

/** Лента сайта: видимые комментарии страницами, под каждым его ответы. Везде новые сверху */
export async function listThreads(page: number): Promise<{ threads: GbThread[]; more: boolean }> {
  const size = GB.page;
  const { results } = await env.DB.prepare(
    `SELECT ${COLS} FROM guestbook WHERE status = 'visible' AND parent_id IS NULL ${ORDER} LIMIT ? OFFSET ?`,
  ).bind(size + 1, page * size).all<GbEntry>();
  const threads: GbThread[] = results.slice(0, size).map((e) => ({ ...withIcon(e), replies: [] }));
  if (threads.length) {
    const { results: replies } = await env.DB.prepare(
      `SELECT ${COLS} FROM guestbook WHERE status = 'visible' AND parent_id IN (${threads.map(() => '?').join(',')}) ${ORDER} LIMIT ${GB.replies}`,
    ).bind(...threads.map((t) => t.id)).all<GbEntry>();
    for (const r of replies) threads.find((t) => t.id === r.parent_id)?.replies.push(withIcon(r));
  }
  return { threads, more: results.length > size };
}

/** Комментарий, который сейчас виден на сайте (ответ виден, только пока виден и его верхний) */
const VISIBLE = `status = 'visible' AND (parent_id IS NULL OR parent_id IN (SELECT id FROM guestbook WHERE status = 'visible'))`;

export async function setLike(id: string, ip: string, on: boolean): Promise<number | null> {
  if (!(await env.DB.prepare(`SELECT 1 FROM guestbook WHERE id = ? AND ${VISIBLE}`).bind(id).first())) return null;
  const [, row] = await env.DB.batch<{ likes: number }>([
    env.DB.prepare(on ? `INSERT OR IGNORE INTO guestbook_likes (entry_id, ip_hash) VALUES (?, ?)` : `DELETE FROM guestbook_likes WHERE entry_id = ? AND ip_hash = ?`).bind(id, ip),
    env.DB.prepare(`UPDATE guestbook SET likes = (SELECT count(*) FROM guestbook_likes WHERE entry_id = ?1) WHERE id = ?1 RETURNING likes`).bind(id),
  ]);
  return row.results[0]?.likes ?? null;
}

export async function addViews(ids: unknown[]) {
  const list = [...new Set(ids.filter((x): x is string => typeof x === 'string'))].slice(0, 50);
  if (!list.length) return;
  await env.DB.prepare(`UPDATE guestbook SET views = views + 1 WHERE status = 'visible' AND id IN (${list.map(() => '?').join(',')})`).bind(...list).run();
}

/** Проверка полей до капчи: пустое и слишком длинное не тратит токен Turnstile */
export function parseEntry(raw: Record<string, unknown>) {
  const name = cleanText(raw.name, false);
  const text = cleanText(raw.text, true);
  if (!name || !text) throw new UploadError(400, 'fields');
  if (name.length > GB.name || text.length > GB.text) throw new UploadError(400, 'long');
  return { name, text, icon: gbIcon(raw.icon), lang: raw.lang === 'ru' ? 'ru' : 'en', parent: typeof raw.parent === 'string' && raw.parent ? raw.parent.slice(0, 32) : null };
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

  // ответ на ответ встаёт под тот же верхний комментарий: вложенность одна
  let parent: string | null = null;
  if (e.parent) {
    const p = await env.DB.prepare(`SELECT coalesce(parent_id, id) AS root FROM guestbook WHERE id = ? AND ${VISIBLE}`).bind(e.parent).first<{ root: string }>();
    if (!p) throw new UploadError(404, 'gone');
    parent = p.root;
  }

  const row = await env.DB.prepare(
    `INSERT INTO guestbook (id, name, text, icon, lang, ip_hash, parent_id) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING ${COLS}`,
  ).bind(shortId(10), e.name, e.text, e.icon, e.lang, ip, parent).first<GbEntry>();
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
