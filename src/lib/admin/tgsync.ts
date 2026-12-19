// Новые посты из Telegram-канала сразу на сайт (с переводом).
// Бот Студии - админ канала, Telegram шлёт ему channel_post / edited_channel_post на /api/tg/hook.
// Вебхук только кладёт обновление в очередь (tg_inbox), а разбор идёт пачкой через ~6 секунд:
// альбом из нескольких сообщений собирается в один пост, а пост, выложенный из Студии,
// к этому времени уже знает свою ссылку в Telegram и не дублируется.
import { env } from 'cloudflare:workers';
import { importOne, splitTags } from './importer';
import { addMedia, getPost, loadConfig, translate, type StudioConfig } from './studio';
import { upsertSource } from '../authors';

const vars = env as unknown as Record<string, string | undefined>;
const HOOK_URL = 'https://murkas.net/api/tg/hook';
const MAX_FILE = 20 * 1024 * 1024; // больше бот скачать не может

/** Секрет вебхука выводится из токена бота, отдельный секрет заводить не нужно */
export async function hookSecret() {
  const token = vars.TG_BOT_TOKEN ?? '';
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`murkas-hook:${token}`));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function api<T>(method: string, body: Record<string, unknown> = {}): Promise<T> {
  const token = vars.TG_BOT_TOKEN;
  if (!token) throw new Error('Нет токена бота: npx wrangler secret put TG_BOT_TOKEN');
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = (await r.json()) as { ok: boolean; result?: T; description?: string };
  if (!j.ok) throw new Error(`Telegram: ${j.description ?? r.status}`);
  return j.result as T;
}

export const hookInfo = () => api<{ url: string; pending_update_count: number; last_error_message?: string; last_error_date?: number }>('getWebhookInfo');
export const hookOn = async () =>
  api('setWebhook', { url: HOOK_URL, secret_token: await hookSecret(), allowed_updates: ['channel_post', 'edited_channel_post'], drop_pending_updates: false });
export const hookOff = () => api('deleteWebhook', {});

// ---------- очередь ----------

export async function enqueue(update: { update_id: number }) {
  await env.DB.prepare(`INSERT OR IGNORE INTO tg_inbox (update_id, body, at) VALUES (?, ?, ?)`).bind(update.update_id, JSON.stringify(update), Date.now()).run();
}

async function lock(ms: number) {
  const now = Date.now();
  await env.DB.prepare(`INSERT OR IGNORE INTO locks (name, until) VALUES ('tg', 0)`).run();
  const r = await env.DB.prepare(`UPDATE locks SET until = ? WHERE name = 'tg' AND until < ?`).bind(now + ms, now).run();
  return r.meta.changes === 1;
}
const unlock = () => env.DB.prepare(`UPDATE locks SET until = 0 WHERE name = 'tg'`).run();

/** Разобрать очередь: всё, что пролежало хотя бы minAge мс (cron подбирает остатки) */
export async function processInbox(minAge = 5000) {
  if (!(await lock(60_000))) return 0;
  let done = 0;
  try {
    const { results } = await env.DB.prepare(`SELECT update_id, body FROM tg_inbox WHERE at <= ? ORDER BY update_id LIMIT 50`).bind(Date.now() - minAge).all<{ update_id: number; body: string }>();
    if (!results.length) return 0;
    const cfg = await loadConfig();
    const touched = new Set<string>();
    for (const r of results) {
      try {
        const u = JSON.parse(r.body) as Update;
        const m = u.channel_post ?? u.edited_channel_post;
        if (m && sameChannel(cfg, m.chat)) {
          const id = await handle(cfg, m, !!u.edited_channel_post);
          if (id) touched.add(id);
        }
      } catch (err) {
        console.error('tg inbox', r.update_id, err);
      }
      await env.DB.prepare(`DELETE FROM tg_inbox WHERE update_id = ?`).bind(r.update_id).run();
      done++;
    }
    // перевод - один раз на пост, после того как собраны все части альбома
    for (const id of touched) await translatePost(cfg, id).catch((err) => console.error('tg translate', id, err));
  } finally {
    await unlock();
  }
  return done;
}

// ---------- разбор сообщения ----------

type User = { id: number; is_bot?: boolean; first_name: string; last_name?: string; username?: string };
type Chat = { id: number; title?: string; username?: string; type: string };
type Entity = { type: string; offset: number; length: number; url?: string };
type FileRef = { file_id: string; file_size?: number; mime_type?: string };
type Message = {
  message_id: number; date: number; chat: Chat; from?: User; author_signature?: string; media_group_id?: string;
  text?: string; caption?: string; entities?: Entity[]; caption_entities?: Entity[];
  photo?: (FileRef & { width: number })[]; video?: FileRef; animation?: FileRef; video_note?: FileRef; document?: FileRef;
  forward_origin?: { type: 'user'; sender_user: User } | { type: 'hidden_user'; sender_user_name: string } | { type: 'chat'; sender_chat: Chat; author_signature?: string } | { type: 'channel'; chat: Chat; author_signature?: string };
};
type Update = { update_id: number; channel_post?: Message; edited_channel_post?: Message };

const chanName = (cfg: StudioConfig) => cfg.tgChannel.trim().replace(/^@/, '').replace(/^https?:\/\/t\.me\//, '').split('/')[0];
function sameChannel(cfg: StudioConfig, c: Chat) {
  const want = chanName(cfg);
  if (!want) return false;
  return /^-?\d+$/.test(want) ? String(c.id) === want || String(c.id) === `-100${want.replace(/^-100/, '')}` : c.username?.toLowerCase() === want.toLowerCase();
}
const postUrl = (c: Chat, mid: number) => (c.username ? `https://t.me/${c.username}/${mid}` : `https://t.me/c/${String(c.id).replace(/^-100/, '')}/${mid}`);
/** ID в том же виде, что в выгрузке: user123 / channel123 (без -100) */
const peerId = (c: { id: number }, kind: 'user' | 'channel') => `${kind}${String(c.id).replace(/^-100/, '')}`;
const userName = (u: User) => [u.first_name, u.last_name].filter(Boolean).join(' ');

/** Текст с ссылками-словами как в импорте: [слово](адрес). Смещения в UTF-16, как у Telegram */
function richText(text: string, ents: Entity[] = []) {
  const links = ents.filter((e) => e.type === 'text_link' && e.url).sort((a, b) => b.offset - a.offset);
  let s = text;
  for (const e of links) s = `${s.slice(0, e.offset)}[${s.slice(e.offset, e.offset + e.length)}](${e.url})${s.slice(e.offset + e.length)}`;
  return s;
}

async function download(f: FileRef, name: string): Promise<File | null> {
  if (f.file_size && f.file_size > MAX_FILE) return null;
  const info = await api<{ file_path?: string; file_size?: number }>('getFile', { file_id: f.file_id }).catch(() => null);
  if (!info?.file_path) return null;
  const r = await fetch(`https://api.telegram.org/file/bot${vars.TG_BOT_TOKEN}/${info.file_path}`);
  if (!r.ok) return null;
  return new File([await r.arrayBuffer()], name, { type: f.mime_type ?? '' });
}

async function handle(cfg: StudioConfig, m: Message, edited: boolean): Promise<string | null> {
  const url = postUrl(m.chat, m.message_id);
  const text = richText(m.text ?? m.caption ?? '', m.entities ?? m.caption_entities).trim();

  // уже есть: пост из Студии (ссылка в копиях) или пришедший раньше
  const studio = await env.DB.prepare(`SELECT post_id FROM post_targets WHERE platform = 'telegram' AND url = ?`).bind(url).first<string>('post_id');
  const own = await env.DB.prepare(`SELECT id, lang FROM posts WHERE source_url = ?`).bind(url).first<{ id: string; lang: 'ru' | 'en' }>();
  if (studio && !own) return null; // пост из Студии: сайт и так источник правды
  if (edited) {
    if (!own) return null;
    if (!text) return null;
    const { text: clean, tags } = splitTags(text);
    await env.DB.prepare(`UPDATE posts SET ${own.lang === 'ru' ? 'text_ru' : 'text_en'} = ?, tags = coalesce(?, tags), tr_stale = 1, updated_at = datetime('now') WHERE id = ?`).bind(clean || null, tags, own.id).run();
    return own.id;
  }
  if (own) return null;

  // часть альбома, который уже начат
  let postId: string | null = null;
  if (m.media_group_id) postId = await env.DB.prepare(`SELECT id FROM posts WHERE tg_group = ?`).bind(m.media_group_id).first<string>('id');

  if (!postId) {
    // репост: откуда переслано
    let fwd = '', fwdId = '';
    const o = m.forward_origin;
    if (o?.type === 'user') { fwd = userName(o.sender_user); fwdId = peerId(o.sender_user, 'user'); if (o.sender_user.is_bot) await markBot(fwdId, fwd); }
    else if (o?.type === 'hidden_user') fwd = o.sender_user_name;
    else if (o?.type === 'channel') { fwd = o.chat.title ?? ''; fwdId = peerId(o.chat, 'channel'); }
    else if (o?.type === 'chat') { fwd = o.sender_chat.title ?? ''; fwdId = peerId(o.sender_chat, 'channel'); }
    const r = await importOne({
      source: 'telegram', url, date: m.date * 1000, text,
      author: m.author_signature ?? (m.from && !m.from.is_bot ? userName(m.from) : ''),
      fromId: m.from && !m.from.is_bot ? peerId(m.from, 'user') : '',
      fwd, fwdId, channel: String(m.chat.id).replace(/^-100/, ''),
      status: 'published', tgGroup: m.media_group_id,
    });
    postId = r.id;
    if (m.media_group_id) await env.DB.prepare(`UPDATE posts SET tg_group = ? WHERE id = ?`).bind(m.media_group_id, postId).run();
  } else if (text) {
    // подпись альбома может прийти не с первым сообщением
    const { text: clean, tags } = splitTags(text);
    await env.DB.prepare(`UPDATE posts SET text_ru = CASE WHEN lang = 'ru' AND text_ru IS NULL THEN ? ELSE text_ru END, text_en = CASE WHEN lang = 'en' AND text_en IS NULL THEN ? ELSE text_en END, tags = coalesce(tags, ?) WHERE id = ?`).bind(clean, clean, tags, postId).run();
  }

  // медиа: фото (самое большое), видео, гифка, кружок, файл-картинка/видео
  const photo = m.photo?.length ? m.photo.reduce((a, b) => (b.width > a.width ? b : a)) : null;
  const file = photo ?? m.video ?? m.animation ?? m.video_note ?? (m.document && /^(image|video)\//.test(m.document.mime_type ?? '') ? m.document : null);
  if (file) {
    const f = await download(file, `tg-${m.message_id}`);
    if (f) await addMedia(postId, [f]);
    else await note(postId, 'Видео или файл больше 20 МБ, бот не может его скачать. Догрузи вручную.');
  }
  return postId;
}

async function markBot(id: string, name: string) {
  await upsertSource(id, name);
  await env.DB.prepare(`UPDATE sources SET bot = 1 WHERE id = ?`).bind(id).run();
}

/** Пометка в админке: что-то не получилось подтянуть */
async function note(postId: string, text: string) {
  const key = 'tg:notes';
  const list = ((await env.SETTINGS.get(key, { type: 'json' })) as { id: string; text: string; at: string }[] | null) ?? [];
  list.unshift({ id: postId, text, at: new Date().toISOString() });
  await env.SETTINGS.put(key, JSON.stringify(list.slice(0, 30)));
}
export const notes = async () => ((await env.SETTINGS.get('tg:notes', { type: 'json' })) as { id: string; text: string; at: string }[] | null) ?? [];

async function translatePost(cfg: StudioConfig, id: string) {
  const full = await getPost(id);
  if (!full) return;
  const p = full.post;
  const orig = p.lang === 'ru' ? p.text_ru : p.text_en;
  const tr = p.lang === 'ru' ? p.text_en : p.text_ru;
  // перевод, проверенный руками, не перезаписываем: он просто останется помеченным как устаревший
  if (!orig?.trim() || p.translation === 'off' || (tr && (!p.tr_stale || p.translation === 'checked')) || !vars.DEEPSEEK_API_KEY) return;
  const out = await translate(cfg, p);
  await env.DB.prepare(`UPDATE posts SET ${p.lang === 'ru' ? 'text_en' : 'text_ru'} = ?, tr_stale = 0 WHERE id = ?`).bind(out, id).run();
}
