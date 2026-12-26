// Студия: сохранение постов, файлы, перевод DeepSeek, выкладка в Telegram и Bluesky.
// Секреты воркера (npx wrangler secret put ...):
//   TG_BOT_TOKEN       - тот же бот, что модерирует. Его надо сделать админом канала с правом публикации
//   BSKY_APP_PASSWORD  - пароль приложения Bluesky (Settings -> Privacy and security -> App passwords)
//   DEEPSEEK_API_KEY   - ключ DeepSeek
// Остальное (какой канал, какой аккаунт Bluesky, глоссарий) - в KV `studio`, меняется в админке.
import { env } from 'cloudflare:workers';
import { sniff, shortId } from '../media-core';
import { PLATFORMS, platform, textFor, lengthFor, parseTags, type Lang, type PlatformKey } from '../posts-core';

const vars = env as unknown as Record<string, string | undefined>;
/** STUDIO_DRY=1 в .dev.vars: никуда не ходить, отвечать заглушками (для локальной проверки) */
const DRY = () => vars.STUDIO_DRY === '1';
let dryId = 100;

// ---------- настройки ----------

export type StudioConfig = {
  tgChannel: string; // @username или -100...
  bskyHandle: string; // murkas.bsky.social
  model: string; // модель DeepSeek
  glossary: string; // как переводить имена и термины, строка на правило
  /** какие платформы включены у нового поста и на каком языке */
  defaults: Partial<Record<PlatformKey, { on: boolean; lang: Lang }>>;
  /** наборы платформ одной кнопкой в редакторе */
  presets: { name: string; platforms: PlatformKey[] }[];
  /** правила стиля Ромы в промпте DeepSeek */
  styleRules: boolean;
  /** вырезать хэштеги в Telegram */
  tgStripTags: boolean;
  /** 18+: медиа в Telegram под спойлером */
  tgSpoiler: boolean;
  /** 18+: на сайте можно один раз ответить «Мне есть 18» */
  ask18: boolean;
  /** 18+: сразу выключать Instagram, TikTok и Shorts */
  sensitiveOff: boolean;
};
const CONFIG_KEY = 'studio';
const DEFAULT_CONFIG: StudioConfig = {
  tgChannel: '',
  bskyHandle: '',
  model: 'deepseek-flash',
  glossary: [
    'Муркас = Murkas (красная панда)',
    'Arbyss не переводить',
    'фурсьют = fursuit, партиал = partial, фуллсьют = fullsuit, кигуруми = kigurumi',
    'кон = con, мит = meet',
  ].join('\n'),
  defaults: { telegram: { on: true, lang: 'ru' }, bluesky: { on: true, lang: 'en' }, x: { on: true, lang: 'en' } },
  presets: [
    { name: 'Всё', platforms: ['telegram', 'bluesky', 'x', 'instagram', 'tiktok', 'youtube'] },
    { name: 'Только RU', platforms: ['telegram'] },
    { name: 'Без видео', platforms: ['telegram', 'bluesky', 'x'] },
  ],
  styleRules: true,
  tgStripTags: true,
  tgSpoiler: true,
  ask18: true,
  sensitiveOff: true,
};
/** cached = для публичных страниц (KV держит значение до минуты) */
export async function loadConfig(cached = false): Promise<StudioConfig> {
  const raw = (await env.SETTINGS.get(CONFIG_KEY, cached ? { type: 'json', cacheTtl: 60 } : { type: 'json' })) as Partial<StudioConfig> | null;
  return { ...DEFAULT_CONFIG, ...(raw ?? {}), defaults: { ...DEFAULT_CONFIG.defaults, ...(raw?.defaults ?? {}) }, presets: raw?.presets ?? DEFAULT_CONFIG.presets };
}
export const saveConfig = (c: StudioConfig) => env.SETTINGS.put(CONFIG_KEY, JSON.stringify(c));
export const secrets = () => ({ tg: !!vars.TG_BOT_TOKEN, bsky: !!vars.BSKY_APP_PASSWORD, deepseek: !!vars.DEEPSEEK_API_KEY });

// ---------- типы ----------

export type PostRow = {
  id: string; status: 'draft' | 'published' | 'hidden'; source: string; source_url: string | null; lang: Lang;
  text_ru: string | null; text_en: string | null; translation: 'auto' | 'checked' | 'off'; tr_stale: number;
  tags: string | null; sensitive: number; pinned: number; views: number; tg_views: number | null; scheduled_at: string | null;
  created_at: string; updated_at: string; published_at: string | null;
};
export type MediaRow = { id: string; post_id: string; position: number; kind: 'image' | 'video'; r2_key: string; mime: string | null; bytes: number | null };
export type TargetRow = {
  post_id: string; platform: PlatformKey; enabled: number; lang: Lang; text: string | null;
  status: 'idle' | 'done' | 'error'; url: string | null; external_id: string | null; error: string | null; updated_at: string | null;
};

export async function getPost(id: string) {
  const [p, m, t] = await env.DB.batch([
    env.DB.prepare(`SELECT * FROM posts WHERE id = ?`).bind(id),
    env.DB.prepare(`SELECT * FROM post_media WHERE post_id = ? ORDER BY position`).bind(id),
    env.DB.prepare(`SELECT * FROM post_targets WHERE post_id = ?`).bind(id),
  ]);
  const post = p.results[0] as PostRow | undefined;
  if (!post) return null;
  return { post, media: m.results as MediaRow[], targets: t.results as TargetRow[] };
}
export type Full = NonNullable<Awaited<ReturnType<typeof getPost>>>;

/** Новый пустой пост со строками платформ по умолчанию */
export async function createPost(cfg: StudioConfig): Promise<string> {
  const id = shortId(8);
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO posts (id) VALUES (?)`).bind(id),
    ...PLATFORMS.map((pl) => {
      const d = cfg.defaults[pl.key];
      return env.DB.prepare(`INSERT INTO post_targets (post_id, platform, enabled, lang) VALUES (?, ?, ?, ?)`).bind(id, pl.key, d?.on ? 1 : 0, d?.lang ?? pl.lang);
    }),
  ]);
  return id;
}

/** Сохранить тексты и флаги. Перевод помечается устаревшим, если поменялся оригинал */
export async function savePost(f: Full, d: { lang: Lang; text_ru: string | null; text_en: string | null; tags: string | null; sensitive: boolean; pinned: boolean; translation: PostRow['translation'] }) {
  const orig = (x: { lang: Lang; text_ru: string | null; text_en: string | null }) => (x.lang === 'ru' ? x.text_ru : x.text_en) ?? '';
  const trChanged = (d.lang === 'ru' ? d.text_en : d.text_ru) !== (f.post.lang === 'ru' ? f.post.text_en : f.post.text_ru);
  let stale = f.post.tr_stale;
  if (orig(d) !== orig(f.post)) stale = 1;
  if (trChanged) stale = 0; // перевод поправили руками
  if (d.translation === 'off') stale = 0;
  await env.DB.prepare(
    `UPDATE posts SET lang = ?, text_ru = ?, text_en = ?, tags = ?, sensitive = ?, pinned = ?, translation = ?, tr_stale = ?, updated_at = datetime('now') WHERE id = ?`,
  ).bind(d.lang, d.text_ru, d.text_en, parseTags(d.tags).join(', ') || null, d.sensitive ? 1 : 0, d.pinned ? 1 : 0,
    trChanged && d.translation === 'auto' ? 'checked' : d.translation, stale, f.post.id).run();
}

export async function saveTargets(id: string, f: FormData) {
  await env.DB.batch(PLATFORMS.map((pl) => env.DB.prepare(`UPDATE post_targets SET enabled = ?, lang = ? WHERE post_id = ? AND platform = ?`)
    .bind(f.get(`on_${pl.key}`) === '1' ? 1 : 0, f.get(`lang_${pl.key}`) === 'en' ? 'en' : 'ru', id, pl.key)));
}

export async function deletePost(f: Full) {
  for (const m of f.media) await env.MEDIA.delete(m.r2_key);
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM post_targets WHERE post_id = ?`).bind(f.post.id),
    env.DB.prepare(`DELETE FROM post_media WHERE post_id = ?`).bind(f.post.id),
    env.DB.prepare(`DELETE FROM post_views WHERE post_id = ?`).bind(f.post.id),
    env.DB.prepare(`DELETE FROM posts WHERE id = ?`).bind(f.post.id),
  ]);
}

// ---------- файлы ----------

const MAX_IMAGE = 25 * 1024 * 1024;
const MAX_VIDEO = 90 * 1024 * 1024; // запрос к воркеру - до 100 МБ

export function sniffVideo(b: Uint8Array): { mime: string; ext: string } | null {
  if (b.length > 12 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) {
    const brand = String.fromCharCode(b[8], b[9], b[10], b[11]);
    return brand === 'qt  ' ? { mime: 'video/quicktime', ext: 'mov' } : { mime: 'video/mp4', ext: 'mp4' };
  }
  if (b.length > 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { mime: 'video/webm', ext: 'webm' };
  return null;
}

export async function addMedia(postId: string, files: File[]) {
  const start = (await env.DB.prepare(`SELECT coalesce(max(position), -1) + 1 AS p FROM post_media WHERE post_id = ?`).bind(postId).first<number>('p')) ?? 0;
  let i = 0;
  const errors: string[] = [];
  for (const f of files.slice(0, 20)) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    const img = sniff(bytes);
    const vid = img ? null : sniffVideo(bytes);
    const type = img ?? vid;
    if (!type) { errors.push(`${f.name}: не картинка и не видео`); continue; }
    if (img && f.size > MAX_IMAGE) { errors.push(`${f.name}: больше 25 МБ`); continue; }
    if (vid && f.size > MAX_VIDEO) { errors.push(`${f.name}: видео больше 90 МБ`); continue; }
    const id = shortId(10);
    const key = `media/${id}.${type.ext}`;
    await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: type.mime } });
    await env.DB.prepare(`INSERT INTO post_media (id, post_id, position, kind, r2_key, mime, bytes) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, postId, start + i++, vid ? 'video' : 'image', key, type.mime, f.size).run();
  }
  return { added: i, errors };
}

export async function removeMedia(postId: string, mediaId: string) {
  const m = await env.DB.prepare(`SELECT r2_key FROM post_media WHERE id = ? AND post_id = ?`).bind(mediaId, postId).first<string>('r2_key');
  if (!m) return;
  await env.MEDIA.delete(m);
  await env.DB.prepare(`DELETE FROM post_media WHERE id = ?`).bind(mediaId).run();
}

export async function moveMedia(postId: string, mediaId: string, dir: -1 | 1) {
  const { results } = await env.DB.prepare(`SELECT id FROM post_media WHERE post_id = ? ORDER BY position`).bind(postId).all<{ id: string }>();
  const ids = results.map((r) => r.id);
  const i = ids.indexOf(mediaId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  await env.DB.batch(ids.map((x, k) => env.DB.prepare(`UPDATE post_media SET position = ? WHERE id = ?`).bind(k, x)));
}

/** Порядок медиа целиком (перетаскивание в редакторе). Первое = обложка */
export async function orderMedia(postId: string, ids: string[]) {
  const { results } = await env.DB.prepare(`SELECT id FROM post_media WHERE post_id = ? ORDER BY position`).bind(postId).all<{ id: string }>();
  const have = results.map((r) => r.id);
  const next = [...ids.filter((x) => have.includes(x)), ...have.filter((x) => !ids.includes(x))];
  await env.DB.batch(next.map((x, k) => env.DB.prepare(`UPDATE post_media SET position = ? WHERE id = ? AND post_id = ?`).bind(k, x, postId)));
}

// ---------- DeepSeek ----------

export type Usage = { month: string; calls: number; input: number; output: number };
const USAGE_KEY = 'studio_usage';
export async function getUsage(): Promise<Usage> {
  const month = new Date().toISOString().slice(0, 7);
  const u = (await env.SETTINGS.get(USAGE_KEY, { type: 'json' })) as Usage | null;
  return u?.month === month ? u : { month, calls: 0, input: 0, output: 0 };
}
async function addUsage(input: number, output: number) {
  const u = await getUsage();
  await env.SETTINGS.put(USAGE_KEY, JSON.stringify({ ...u, calls: u.calls + 1, input: u.input + input, output: u.output + output }));
}

const STYLE = [
  'Пиши живо и просто, как пишет сам автор: короткие фразы, разговорный тон, эмодзи оставляй где были.',
  'Без длинных тире (только дефис), без канцелярита, без конструкций «не просто А, а Б».',
  'Хэштеги, ники (@...), ссылки и названия брендов не переводи.',
].join('\n');

async function deepseek(cfg: StudioConfig, system: string, user: string, json = false): Promise<string> {
  const key = vars.DEEPSEEK_API_KEY;
  if (!key) throw new Error('Нет ключа DeepSeek: npx wrangler secret put DEEPSEEK_API_KEY');
  const body: Record<string, unknown> = {
    model: cfg.model || 'deepseek-flash',
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    temperature: 0.3,
    max_tokens: 4000,
    thinking: { type: 'disabled' },
  };
  if (json) body.response_format = { type: 'json_object' };
  if (DRY()) return json ? '{"tags": ["furry", "fursuit", "Toronto"]}' : `[DRY] ${user.slice(0, 200)}`;
  const call = (b: Record<string, unknown>) =>
    fetch('https://api.deepseek.com/chat/completions', { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify(b) });
  let res = await call(body);
  if (res.status === 400) {
    // старые модели не знают поле thinking
    delete body.thinking;
    res = await call(body);
  }
  if (!res.ok) throw new Error(`DeepSeek ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
  await addUsage(data.usage?.prompt_tokens ?? 0, data.usage?.completion_tokens ?? 0).catch(() => {});
  const out = data.choices?.[0]?.message?.content?.trim();
  if (!out) throw new Error('DeepSeek вернул пустой ответ');
  return out;
}

/** Перевести оригинал на второй язык. note = что поправить (комментарий из редактора) */
export async function translate(cfg: StudioConfig, p: PostRow, note?: string | null) {
  const from = p.lang;
  const to: Lang = from === 'ru' ? 'en' : 'ru';
  const src = (from === 'ru' ? p.text_ru : p.text_en) ?? '';
  if (!src.trim()) throw new Error('Нечего переводить');
  const prev = to === 'en' ? p.text_en : p.text_ru;
  const sys = [
    `Ты переводишь посты фурри-блогера из соцсетей с ${from === 'ru' ? 'русского на английский' : 'английского на русский'}.`,
    'Верни только перевод, без пояснений и кавычек.',
    cfg.styleRules ? STYLE : '',
    cfg.glossary ? `Глоссарий:\n${cfg.glossary}` : '',
  ].filter(Boolean).join('\n\n');
  const user = note && prev ? `Оригинал:\n${src}\n\nТекущий перевод:\n${prev}\n\nЧто поправить: ${note}` : src;
  return deepseek(cfg, sys, user);
}

/** Перевести короткие подписи (вишлист) на английский, порядок строк сохраняется */
export async function translateLabels(cfg: StudioConfig, labels: string[]): Promise<string[]> {
  if (DRY()) return labels.map((l) => (l ? `[DRY] ${l}` : ''));
  const sys = [
    'Переведи подписи к вещам из вишлиста на английский: коротко и естественно. Бренды и модели не переводи. То, что уже на английском, оставь как есть.',
    'На входе JSON-массив строк. Ответ строго JSON: {"items": ["..."]}, столько же строк в том же порядке.',
    cfg.glossary ? `Глоссарий:\n${cfg.glossary}` : '',
  ].filter(Boolean).join('\n\n');
  const out = JSON.parse(await deepseek(cfg, sys, JSON.stringify(labels), true)) as { items?: unknown };
  if (!Array.isArray(out.items) || out.items.length !== labels.length) throw new Error('Перевод не получился, попробуй ещё раз');
  return out.items.map(String);
}

/** Сократить текст под лимит платформы */
export async function shorten(cfg: StudioConfig, text: string, limit: number, lang: Lang) {
  const sys = [
    `Сократи пост до ${limit} символов${lang === 'en' ? ' (текст на английском, так и оставь)' : ''}, сохрани смысл и тон. Хэштеги в конце не считай частью смысла, их можно убрать.`,
    'Верни только готовый текст.',
    cfg.styleRules ? STYLE : '',
  ].filter(Boolean).join('\n\n');
  return deepseek(cfg, sys, text);
}

/** ИИ-помощник: переписать текст по просьбе («короче», «проще», свой комментарий) на том же языке */
export const ASSIST: Record<string, string> = {
  short: 'Сделай заметно короче, убери лишнее, смысл оставь.',
  simple: 'Сделай проще: короткие фразы, понятные слова.',
  warm: 'Сделай теплее и дружелюбнее, без сюсюканья.',
  noemoji: 'Убери все эмодзи, текст не меняй.',
  tiktok: 'Перепиши как подпись к TikTok: коротко, цепляющая первая строка, разговорно.',
};
export async function rewrite(cfg: StudioConfig, text: string, ask: string, lang: Lang) {
  if (!text.trim()) throw new Error('Сначала напиши текст');
  const sys = [
    `Ты редактор постов фурри-блогера. Перепиши пост по просьбе автора${lang === 'en' ? ' (текст на английском, так и оставь)' : ''}.`,
    'Хэштеги, ники, ссылки оставь как были. Верни только готовый текст, без пояснений и кавычек.',
    cfg.styleRules ? STYLE : '',
    cfg.glossary ? `Глоссарий:\n${cfg.glossary}` : '',
  ].filter(Boolean).join('\n\n');
  return deepseek(cfg, sys, `Просьба: ${ask}\n\nПост:\n${text}`);
}

/** Предложить теги: общие для поста, на английском и русском вперемешку как принято в фандоме */
export async function suggestTags(cfg: StudioConfig, p: PostRow) {
  const text = [p.text_ru, p.text_en].filter(Boolean).join('\n\n');
  if (!text.trim()) throw new Error('Сначала напиши текст');
  const sys = 'Подбери 5-10 хэштегов для поста фурри-блогера (фурсьюты, конвенты, Торонто). Популярные англоязычные теги фандома плюс точные по теме. Ответ строго JSON: {"tags": ["..."]}, без #.';
  const out = await deepseek(cfg, sys, text, true);
  try {
    const j = JSON.parse(out) as { tags?: string[] };
    return parseTags((j.tags ?? []).join(','));
  } catch {
    return parseTags(out.replace(/[#\[\]"]/g, ''));
  }
}

// ---------- выкладка ----------

const SITE = 'https://murkas.net';

async function setTarget(postId: string, pl: PlatformKey, r: { status: TargetRow['status']; url?: string | null; external_id?: string | null; error?: string | null }) {
  await env.DB.prepare(`UPDATE post_targets SET status = ?, url = coalesce(?, url), external_id = coalesce(?, external_id), error = ?, updated_at = datetime('now') WHERE post_id = ? AND platform = ?`)
    .bind(r.status, r.url ?? null, r.external_id ?? null, r.error ?? null, postId, pl).run();
}

async function blobOf(m: MediaRow): Promise<Blob> {
  const o = await env.MEDIA.get(m.r2_key);
  if (!o) throw new Error(`Файл ${m.id} пропал из хранилища`);
  return new Blob([await o.arrayBuffer()], { type: m.mime ?? 'application/octet-stream' });
}

async function tg<T>(method: string, form: FormData | Record<string, unknown>): Promise<T> {
  const token = vars.TG_BOT_TOKEN;
  if (!token) throw new Error('Нет токена бота: npx wrangler secret put TG_BOT_TOKEN');
  if (DRY()) {
    console.log('[dry tg]', method, form instanceof FormData ? [...form.keys()] : form);
    const one = { message_id: ++dryId };
    return (method === 'sendMediaGroup' ? [one] : one) as T;
  }
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, form instanceof FormData
    ? { method: 'POST', body: form }
    : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(form) });
  const data = (await res.json()) as { ok: boolean; result?: T; description?: string };
  if (!data.ok) throw new Error(`Telegram: ${data.description ?? res.status}`);
  return data.result as T;
}

/** Telegram с хэштегами или без - по настройке */
const tgPlatform = (cfg: StudioConfig) => ({ ...platform('telegram')!, hashtags: !cfg.tgStripTags });

const tgLink = (channel: string, mid: number) =>
  channel.startsWith('@') ? `https://t.me/${channel.slice(1)}/${mid}` : `https://t.me/c/${channel.replace(/^-100/, '')}/${mid}`;

async function toTelegram(cfg: StudioConfig, f: Full, t: TargetRow) {
  const chat = cfg.tgChannel.trim();
  if (!chat) throw new Error('Не указан канал: Посты -> Настройки Студии');
  const pl = tgPlatform(cfg);
  const text = textFor(f.post, pl, t.lang, t.text);
  const spoiler = !!f.post.sensitive && cfg.tgSpoiler;
  const media = f.media.slice(0, 10);
  type Msg = { message_id: number };
  let first: Msg;
  if (!media.length) {
    if (!text) throw new Error('Пустой пост');
    first = await tg<Msg>('sendMessage', { chat_id: chat, text, link_preview_options: { is_disabled: false } });
  } else {
    const fitsCaption = [...text].length <= (pl.captionLimit ?? 1024);
    const caption = fitsCaption ? text : undefined;
    const form = new FormData();
    form.append('chat_id', chat);
    if (media.length === 1) {
      const m = media[0];
      const method = m.kind === 'video' ? 'sendVideo' : 'sendPhoto';
      form.append(m.kind === 'video' ? 'video' : 'photo', await blobOf(m), m.r2_key.split('/').pop());
      if (caption) form.append('caption', caption);
      if (spoiler) form.append('has_spoiler', 'true');
      if (m.kind === 'video') form.append('supports_streaming', 'true');
      first = await tg<Msg>(method, form);
    } else {
      const items = [];
      for (const [i, m] of media.entries()) {
        const name = `f${i}`;
        form.append(name, await blobOf(m), m.r2_key.split('/').pop());
        items.push({ type: m.kind === 'video' ? 'video' : 'photo', media: `attach://${name}`, ...(i === 0 && caption ? { caption } : {}), ...(spoiler ? { has_spoiler: true } : {}) });
      }
      form.append('media', JSON.stringify(items));
      first = (await tg<Msg[]>('sendMediaGroup', form))[0];
    }
    // длинный текст не влезает в подпись - отдельным сообщением ответом на медиа
    if (!fitsCaption) await tg<Msg>('sendMessage', { chat_id: chat, text, reply_parameters: { message_id: first.message_id } });
  }
  return { url: tgLink(chat, first.message_id), external_id: String(first.message_id) };
}

/** Поправить уже вышедший пост в Telegram (текст или подпись) */
export async function updateTelegram(cfg: StudioConfig, f: Full, t: TargetRow) {
  if (!t.external_id) throw new Error('Пост ещё не выходил в Telegram');
  const pl = tgPlatform(cfg);
  const text = textFor(f.post, pl, t.lang, t.text);
  const chat = cfg.tgChannel.trim();
  const mid = Number(t.external_id);
  if (f.media.length && [...text].length <= (pl.captionLimit ?? 1024)) await tg('editMessageCaption', { chat_id: chat, message_id: mid, caption: text });
  else if (!f.media.length) await tg('editMessageText', { chat_id: chat, message_id: mid, text });
  else throw new Error('Длинный текст ушёл отдельным сообщением, его правь в Telegram');
}

// --- Bluesky ---

type BskySession = { accessJwt: string; did: string };
async function bsky<T>(method: string, body: unknown, s?: BskySession, raw?: { type: string; data: ArrayBuffer }): Promise<T> {
  if (DRY()) {
    console.log('[dry bsky]', method, raw ? `${raw.type} ${raw.data.byteLength}B` : JSON.stringify(body).slice(0, 400));
    return { accessJwt: 'x', did: 'did:plc:dry', blob: { ref: 'x' }, uri: `at://did:plc:dry/app.bsky.feed.post/dry${++dryId}` } as T;
  }
  const res = await fetch(`https://bsky.social/xrpc/${method}`, {
    method: 'POST',
    headers: { ...(s ? { authorization: `Bearer ${s.accessJwt}` } : {}), 'content-type': raw ? raw.type : 'application/json' },
    body: raw ? raw.data : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { message?: string; error?: string };
  if (!res.ok) throw new Error(`Bluesky: ${data.message ?? data.error ?? res.status}`);
  return data;
}

const enc = new TextEncoder();
/** Ссылки и хэштеги в Bluesky кликабельны только через facets с байтовыми смещениями */
function facets(text: string) {
  const out: unknown[] = [];
  const byteAt = (i: number) => enc.encode(text.slice(0, i)).length;
  for (const m of text.matchAll(/https?:\/\/[^\s)]+/g)) {
    out.push({ index: { byteStart: byteAt(m.index!), byteEnd: byteAt(m.index! + m[0].length) }, features: [{ $type: 'app.bsky.richtext.facet#link', uri: m[0] }] });
  }
  for (const m of text.matchAll(/(^|\s)(#[\p{L}\p{N}_]+)/gu)) {
    const s = m.index! + m[1].length;
    out.push({ index: { byteStart: byteAt(s), byteEnd: byteAt(s + m[2].length) }, features: [{ $type: 'app.bsky.richtext.facet#tag', tag: m[2].slice(1) }] });
  }
  return out;
}

type Images = { input(s: ReadableStream): { transform(o: object): { output(o: object): Promise<{ response(): Response }> } } };
/** Bluesky берёт картинки до ~1 МБ: уменьшаем через Cloudflare Images */
async function smallImage(m: MediaRow): Promise<{ type: string; data: ArrayBuffer }> {
  const o = await env.MEDIA.get(m.r2_key);
  if (!o) throw new Error('Файл пропал');
  if ((m.bytes ?? 0) < 950_000) return { type: m.mime ?? 'image/jpeg', data: await o.arrayBuffer() };
  const images = (env as unknown as { IMAGES?: Images }).IMAGES;
  if (!images) throw new Error('Картинка больше 1 МБ, а уменьшать нечем');
  for (const width of [2000, 1600, 1200]) {
    const src = await env.MEDIA.get(m.r2_key);
    const r = (await images.input(src!.body).transform({ width, fit: 'scale-down' }).output({ format: 'image/jpeg', quality: 82 })).response();
    const data = await r.arrayBuffer();
    if (data.byteLength < 950_000) return { type: 'image/jpeg', data };
  }
  throw new Error('Не получилось ужать картинку до 1 МБ');
}

async function toBluesky(cfg: StudioConfig, f: Full, t: TargetRow) {
  const handle = cfg.bskyHandle.trim().replace(/^@/, '');
  if (!handle) throw new Error('Не указан аккаунт Bluesky: Посты -> Настройки Студии');
  if (!vars.BSKY_APP_PASSWORD) throw new Error('Нет пароля приложения: npx wrangler secret put BSKY_APP_PASSWORD');
  const pl = platform('bluesky')!;
  const text = textFor(f.post, pl, t.lang, t.text);
  if (lengthFor(pl, text) > pl.limit) throw new Error(`Длиннее ${pl.limit} символов: сократи текст для Bluesky`);
  const s = await bsky<BskySession>('com.atproto.server.createSession', { identifier: handle, password: vars.BSKY_APP_PASSWORD });
  const record: Record<string, unknown> = { $type: 'app.bsky.feed.post', text, facets: facets(text), createdAt: new Date().toISOString(), langs: [t.lang] };
  const imgs = f.media.filter((m) => m.kind === 'image').slice(0, 4);
  if (imgs.length) {
    const images = [];
    for (const m of imgs) {
      const blob = await bsky<{ blob: unknown }>('com.atproto.repo.uploadBlob', null, s, await smallImage(m));
      images.push({ alt: '', image: blob.blob });
    }
    record.embed = { $type: 'app.bsky.embed.images', images };
  } else if (f.media.some((m) => m.kind === 'video')) {
    // видео в Bluesky грузится отдельным сервисом; пока даём ссылку на пост на сайте
    record.embed = { $type: 'app.bsky.embed.external', external: { uri: `${SITE}/posts/${f.post.id}`, title: 'murkas.net', description: text.slice(0, 200) } };
  }
  if (f.post.sensitive) record.labels = { $type: 'com.atproto.label.defs#selfLabels', values: [{ val: 'sexual' }] };
  const r = await bsky<{ uri: string }>('com.atproto.repo.createRecord', { repo: s.did, collection: 'app.bsky.feed.post', record }, s);
  const rkey = r.uri.split('/').pop();
  return { url: `https://bsky.app/profile/${handle}/post/${rkey}`, external_id: r.uri };
}

const SENDERS: Partial<Record<PlatformKey, (cfg: StudioConfig, f: Full, t: TargetRow) => Promise<{ url: string; external_id: string }>>> = {
  telegram: toTelegram,
  bluesky: toBluesky,
};
export const canAuto = (k: PlatformKey) => !!SENDERS[k];

/** Выложить на одну платформу. Ошибка сохраняется в строке платформы, остальные не страдают */
export async function sendTo(cfg: StudioConfig, f: Full, k: PlatformKey) {
  const t = f.targets.find((x) => x.platform === k);
  const send = SENDERS[k];
  if (!t || !send) return { ok: false, error: 'Эта платформа только вручную' };
  try {
    const r = await send(cfg, f, t);
    await setTarget(f.post.id, k, { status: 'done', ...r, error: null });
    return { ok: true, url: r.url };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    await setTarget(f.post.id, k, { status: 'error', error });
    return { ok: false, error };
  }
}

/** Опубликовать: на сайт сразу, на включённые авто-платформы, где ещё не вышло */
export async function publish(cfg: StudioConfig, f: Full) {
  await env.DB.prepare(`UPDATE posts SET status = 'published', published_at = coalesce(published_at, datetime('now')), updated_at = datetime('now') WHERE id = ?`).bind(f.post.id).run();
  const results: { k: PlatformKey; ok: boolean; error?: string }[] = [];
  for (const t of f.targets) {
    if (!t.enabled || t.status === 'done' || !canAuto(t.platform)) continue;
    const pl = platform(t.platform)!;
    if (pl.needs === 'media' && !f.media.length) continue;
    if (pl.needs === 'video' && !f.media.some((m) => m.kind === 'video')) continue;
    const r = await sendTo(cfg, f, t.platform);
    results.push({ k: t.platform, ...r });
  }
  return results;
}

/** Отметить ручную выкладку: вставил ссылку на пост в соцсети */
export async function markManual(postId: string, k: PlatformKey, url: string | null) {
  await setTarget(postId, k, url ? { status: 'done', url, error: null } : { status: 'idle', error: null });
  if (!url) await env.DB.prepare(`UPDATE post_targets SET url = NULL WHERE post_id = ? AND platform = ?`).bind(postId, k).run();
}

/** 18+ включили: выключить платформы, где такое не любят (если ещё не выкладывали) */
export async function sensitiveOff(postId: string) {
  await env.DB.prepare(`UPDATE post_targets SET enabled = 0 WHERE post_id = ? AND platform IN ('instagram', 'tiktok', 'youtube') AND status != 'done'`).bind(postId).run();
}

export async function setOwnText(postId: string, k: PlatformKey, text: string | null) {
  await env.DB.prepare(`UPDATE post_targets SET text = ? WHERE post_id = ? AND platform = ?`).bind(text, postId, k).run();
}
