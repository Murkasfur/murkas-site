// Логика бота: команды, кнопки и пошаговые диалоги.
import type { Env } from './env';
import { api, downloadFile, send, edit, answer, esc, type Update, type Message, type CallbackQuery, type Keyboard } from './tg';
import { SETTINGS_KEY, mergeSettings, type Settings } from '../../src/lib/settings-core';
import { pages, type PageKey } from '../../src/data/site';
import { computeNow, type NowSource } from '../../src/lib/now-core';
import { getWeather, describe, deg } from '../../src/lib/weather';
import { mediaCallback, pendingCommand, rejectedCommand, storageLine, navRows, scopeOf, showViewer, refreshViewerText } from './media';
import { sniff, sniffAudio, shortId } from '../../src/lib/media-core';
import {
  STATUSES, statusLabel, parsePair, parseDate, parseDay, parseUrl, dateText,
  listEvents, getEvent, insertEvent, updateEvent, deleteEvent, nested, forNow, KINDS, kindLabel, type Kind,
  type EventDraft, type EventRow, type Status,
} from './events';
import { charactersCommand, charText, charFile, charCallback, type CharState } from './characters';
import { wantText, wantPhoto, wantDelete, WANT_HELP } from './wishlist';
import { datesCommand, datesText, datesCallback, type DateState } from './dates';
import { guestbookCallback } from './guestbook';

// ---------- состояние диалога (таблица bot_state) ----------

type Field = 'title' | 'city' | 'date' | 'venue' | 'url';
type State =
  | { flow: 'add'; step: Field | 'kind' | 'status' | 'confirm'; draft: EventDraft }
  | { flow: 'edit'; id: string; field: Field }
  | { flow: 'now' }
  | { flow: 'homeLabel'; id: string; slot: number }
  | { flow: 'hero' }
  | { flow: 'vibe'; field: 'title' | 'artist' | 'cover' }
  | { flow: 'mediaEdit'; id: string; field: 'title' | 'caption' | 'author' | 'date'; msgId: number; scope: string | null }
  | { flow: 'default' }
  | CharState
  | DateState;

const getState = async (env: Env, chat: number) => {
  const row = await env.DB.prepare(`SELECT state FROM bot_state WHERE chat_id = ?`).bind(chat).first<{ state: string }>();
  return row ? (JSON.parse(row.state) as State) : null;
};
const setState = (env: Env, chat: number, s: State) =>
  env.DB.prepare(
    `INSERT INTO bot_state (chat_id, state) VALUES (?, ?)
     ON CONFLICT (chat_id) DO UPDATE SET state = excluded.state, updated_at = datetime('now')`,
  ).bind(chat, JSON.stringify(s)).run();
const clearState = (env: Env, chat: number) => env.DB.prepare(`DELETE FROM bot_state WHERE chat_id = ?`).bind(chat).run();

// ---------- настройки сайта (KV) ----------

const getSettings = async (env: Env) => mergeSettings(await env.SETTINGS.get(SETTINGS_KEY, 'json'));
const saveSettings = (env: Env, s: Settings) => env.SETTINGS.put(SETTINGS_KEY, JSON.stringify(s));

const PAGE_NAMES: Record<PageKey, string> = {
  home: 'Главная', characters: 'Персонажи', fursuits: 'Фурсьюты', events: 'Ивенты',
  photos: 'Фото', arts: 'Арт', posts: 'Посты', portfolio: 'Портфолио',
};

// ---------- тексты ----------

const HELP = `<b>Бот murkas.net</b> 🐾

<b>Сайт</b>
/status - что сейчас на сайте
/maintenance - закрыть или открыть весь сайт
/pages - какие страницы готовы, а какие «в работе»
/now - ручной статус в «Сейчас» (сверх расписания)
/default - статус, когда ничего не происходит

<b>Персонажи и фурсьюты</b>
/characters - все тексты, фото, памятки и состав костюмов

<b>Ивенты</b>
/events - список, нажми на ивент чтобы изменить
/addevent - добавить новый
/dates - важные даты: дни рождения и праздники

<b>Вишлист</b>
/want - добавить вещь: ссылка или пара слов. Ссылку или фото с подписью можно прислать и без команды

<b>Загрузки</b>
/pending - что ждёт проверки
/rejected - отклонённые (вернуть или удалить)
/limit - сколько файлов в сутки можно загрузить с одного IP
/photos, /arts - листать всё, что уже на сайте, и править
/home - три фото в карточке «Фурсьюты» на главной
/hero - картинка в карточке «Привет, это» на главной
/vibe - трек в «Мой вайб» (пришли аудиофайл)

/cancel - отменить то, что делаешь сейчас`;

const ASK: Record<Field, string> = {
  title: 'Как называется?\n<i>Русское | English</i>, если одинаково - просто одно.\nНапример: <code>Зимний мит | Winter meet</code>',
  city: 'Где?\n<i>Русское | English</i>. Например: <code>Торонто | Toronto</code>',
  date: `Когда?
<code>12.12.2026 18:00-22:00</code> - мит, пати, панель (со временем)
<code>12.12.2026</code> - конвент на весь день
<code>12.12.2026 14.12.2026</code> - конвент на несколько дней
<code>~2027-03</code> - точной даты нет, примерно март 2027
<code>~2027-07 лето 2027 | summer 2027</code> - примерно, со своей подписью`,
  venue: 'Где именно? Отель, парк, бар...\n<i>Русское | English</i>, если одинаково - просто одно.\nНапример: <code>Sheraton Centre Toronto</code>',
  url: 'Ссылка на сайт ивента (https://...)',
};
const ASK_SUB_DATE = 'Когда?\n<code>14.02.2027 18:00-22:00</code> - день и время\n<code>14.02.2027</code> - только день';
const STEPS = 7;
const wizardTitle = (step: number, d: EventDraft) => (d.parent_id ? '<b>Новый подивент</b>' : `<b>Новый ивент</b> ${step}/${STEPS}`);
const kindRow = (prefix: string): Keyboard => [KINDS.map((k) => ({ text: `${k.emoji} ${k.ru}`, callback_data: prefix + k.key }))];

const CANCEL_BTN = { text: 'Отмена', callback_data: 'x' };

/** Прошёл, а статус «Буду в…» - сайт сам считает его посещённым (src/lib/events.ts) */
const autoWent = (e: EventDraft) => {
  const end = e.end_date ?? e.start_date;
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
  return !!end && end < today && ['full', 'partial', 'nosuit'].includes(e.status ?? '');
};

function eventCard(e: EventDraft & { id?: string }, parent?: EventRow | null) {
  const pair = (ru?: string | null, en?: string | null) => esc(ru ?? '?') + (en ? ` <i>/ ${esc(en)}</i>` : '');
  return [
    `<b>${pair(e.title_ru, e.title_en)}</b>`,
    parent ? `↳ внутри: ${esc(parent.title_ru)}` : `📍 ${pair(e.city_ru, e.city_en)}`,
    `📅 ${esc(dateText(e))}${e.approx_en ? ` <i>/ ${esc(e.approx_en)}</i>` : ''}`,
    parent ? '' : kindLabel(e.kind),
    e.venue_ru ? `🏛 ${pair(e.venue_ru, e.venue_en)}` : '',
    statusLabel(e.status ?? 'full') + (autoWent(e) ? '\n<i>Ивент прошёл - на сайте уже «Был». Если не пошёл, поставь «Не был».</i>' : ''),
    e.url ? `🔗 ${esc(e.url)}` : '',
  ].filter(Boolean).join('\n');
}

/** Карточка ивента с кнопками. У кона - его подивенты, у подивента - ссылка назад на кон */
async function eventScreen(env: Env, e: EventRow): Promise<[string, Keyboard]> {
  if (e.parent_id) {
    const parent = await getEvent(env.DB, e.parent_id);
    return [eventCard(e, parent), [
      [{ text: '✏️ Название', callback_data: `ef:${e.id}:title` }, { text: '✏️ Место', callback_data: `ef:${e.id}:venue` }],
      [{ text: '✏️ Дата', callback_data: `ef:${e.id}:date` }, { text: '✏️ Ссылка', callback_data: `ef:${e.id}:url` }],
      [{ text: '👗 В каких образах был', callback_data: `ch:ev:${e.id}` }],
      ...statusRows(`es:${e.id}:`),
      [{ text: '🗑 Удалить', callback_data: `ed:${e.id}` }, { text: '← К кону', callback_data: `ev:${e.parent_id}` }],
    ]];
  }
  const kids = nested(await listEvents(env.DB)).filter((k) => k.parent_id === e.id);
  const kb = eventKb(e.id);
  const subs: Keyboard = [
    ...kids.map((k) => [{ text: `↳ ${k.title_ru}${k.start_time ? `, ${k.start_time}` : ''}`.slice(0, 60), callback_data: `ev:${k.id}` }]),
    [{ text: '➕ Подивент', callback_data: `ea:${e.id}` }],
  ];
  return [eventCard(e) + (kids.length ? `\n🎪 Подивентов: ${kids.length}` : ''), [...kb.slice(0, -1), ...subs, ...kb.slice(-1)]];
}

const eventKb = (id: string): Keyboard => [
  [{ text: '✏️ Название', callback_data: `ef:${id}:title` }, { text: '✏️ Город', callback_data: `ef:${id}:city` }],
  [{ text: '✏️ Дата', callback_data: `ef:${id}:date` }, { text: '✏️ Ссылка', callback_data: `ef:${id}:url` }],
  [{ text: '✏️ Тип', callback_data: `ek:${id}` }, { text: '✏️ Место', callback_data: `ef:${id}:venue` }],
  [{ text: '👗 В каких образах был', callback_data: `ch:ev:${id}` }],
  ...statusRows(`es:${id}:`),
  [{ text: '🗑 Удалить', callback_data: `ed:${id}` }, { text: '← К списку', callback_data: 'el' }],
];

const statusRows = (prefix: string): Keyboard => {
  const btns = STATUSES.map((s) => ({ text: `${s.emoji} ${s.ru}`, callback_data: prefix + s.key }));
  return [btns.slice(0, 2), btns.slice(2, 4), btns.slice(4, 6)];
};

async function eventsList(env: Env): Promise<[string, Keyboard]> {
  const all = await listEvents(env.DB);
  const today = new Date().toISOString().slice(0, 10);
  const monthAgo = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const key = (e: EventRow) => e.start_date ?? e.sort_key ?? '9999';
  // будущие + последний месяц; старое в архиве, его редко надо трогать
  const top = all.filter((e) => !e.parent_id && key(e) >= monthAgo).slice(0, 30);
  const ids = new Set(top.map((e) => e.id));
  const shown = nested(all).filter((e) => ids.has(e.parent_id ?? e.id)).slice(0, 80);
  const kb: Keyboard = shown.map((e) => [
    { text: `${e.parent_id ? '↳ ' : key(e) < today ? '· ' : ''}${dateText(e)} - ${e.title_ru}`.slice(0, 60), callback_data: `ev:${e.id}` },
  ]);
  kb.push([{ text: '➕ Добавить ивент', callback_data: 'ea' }]);
  kb.push([{ text: '⭐ Важные даты', callback_data: 'sd:l' }]);
  const old = all.length - shown.length;
  return [`<b>Ивенты</b> (${all.length})${old ? `\nСтарше месяца не показываю: ${old}` : ''}\nНажми, чтобы изменить:`, kb];
}

async function statusText(env: Env) {
  const s = await getSettings(env);
  const db = await env.DB.prepare(
    `SELECT (SELECT count(*) FROM events) AS events,
            (SELECT count(*) FROM media WHERE status = 'published') AS published,
            (SELECT count(*) FROM media WHERE status = 'pending') AS pending`,
  ).first<{ events: number; published: number; pending: number }>();
  const wip = pages.filter((p) => s.pages[p.key] === 'wip').map((p) => PAGE_NAMES[p.key]);
  const now = await currentNow(env, s);
  const w = await getWeather();
  const wd = w && describe(w);
  return `<b>murkas.net</b>
${s.maintenance ? '🔴 Сайт закрыт (maintenance)' : '🟢 Сайт открыт'}
🚧 В работе: ${wip.length ? wip.join(', ') : 'ничего'}
💬 Сейчас: ${esc(now.ru)} <i>/ ${esc(now.en)}</i> (${SOURCE[now.source]})
🌡 Погода: ${w && wd ? `${wd.icon} ${deg(w.temp)}, ${wd.ru.toLowerCase()}, ощущается ${deg(w.feels)}` : 'не получилось узнать'}
🎵 Мой вайб: ${s.vibe ? `${esc(s.vibe.title || 'без названия')}${s.vibe.artist ? ` - ${esc(s.vibe.artist)}` : ''}` : 'без звука'} (/vibe)

📅 Ивентов: ${db?.events ?? 0}
🖼 Опубликовано фото и артов: ${db?.published ?? 0}
⏳ Ждут модерации: ${db?.pending ?? 0}${db?.pending ? ' (/pending)' : ''}
${await storageLine(env)}
📤 Лимит загрузок: ${s.uploadLimit} в сутки с одного IP`;
}

const SOURCE: Record<NowSource, string> = {
  manual: 'вручную', event: 'ивент', sleep: 'сон', con: 'конвент', holiday: 'праздник', class: 'пары', weather: 'погода', default: 'по умолчанию',
};

async function currentNow(env: Env, s?: Settings) {
  const settings = s ?? (await getSettings(env));
  const [events, weather] = await Promise.all([listEvents(env.DB), getWeather()]);
  return computeNow(new Date(), forNow(events), settings, weather);
}

/** «Текст | Text 2ч» -> пара + срок. Срок: 30м, 2ч, 1д (или 30m, 2h, 1d) */
function parseManual(text: string): { ru: string; en: string; until: string | null } | null {
  let t = text.trim();
  let until: string | null = null;
  const d = t.match(/\s+(\d+)\s*(м|мин|m|ч|h|д|d)$/i);
  if (d) {
    const unit = d[2].toLowerCase();
    const ms = +d[1] * (unit.startsWith('м') || unit === 'm' ? 60e3 : unit === 'ч' || unit === 'h' ? 3600e3 : 864e5);
    until = new Date(Date.now() + ms).toISOString();
    t = t.slice(0, d.index).trim();
  }
  const p = parsePair(t);
  return p ? { ru: p[0], en: p[1] ?? p[0], until } : null;
}

const untilText = (until: string | null) =>
  until
    ? `до ${new Date(until).toLocaleString('ru-RU', { timeZone: 'America/Toronto', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`
    : 'пока не снимешь (/now авто)';

async function nowScreen(env: Env): Promise<[string, Keyboard]> {
  const s = await getSettings(env);
  const now = await currentNow(env, s);
  const lines = [
    `<b>Сейчас на сайте:</b> ${esc(now.ru)} <i>/ ${esc(now.en)}</i>`,
    `Источник: ${SOURCE[now.source]}`,
  ];
  if (s.manual) lines.push(`\nРучной статус ${untilText(s.manual.until)}`);
  lines.push(
    '',
    'Поставить свой: <code>/now Гуляю | Walking 2ч</code>',
    'Срок: <code>30м</code>, <code>2ч</code>, <code>1д</code>. Без срока - висит, пока не снимешь.',
    `По умолчанию: <i>${esc(s.now.ru)}</i> (/default)`,
  );
  const kb: Keyboard = s.manual ? [[{ text: '🔄 Вернуть расписание', callback_data: 'nowauto' }]] : [];
  return [lines.join('\n'), kb];
}

const maintKb = (on: boolean): Keyboard => [[on ? { text: '🟢 Открыть сайт', callback_data: 'mt:off' } : { text: '🔴 Закрыть сайт', callback_data: 'mt:on' }]];
const maintText = (on: boolean) =>
  on ? '🔴 Сайт <b>закрыт</b>: все видят «Сайт ненадолго закрыт».' : '🟢 Сайт <b>открыт</b>.';

const pagesKb = (s: Settings): Keyboard =>
  pages.filter((p) => p.key !== 'home').map((p) => [
    { text: `${s.pages[p.key] === 'wip' ? '🚧' : '✅'} ${PAGE_NAMES[p.key]}`, callback_data: `pg:${p.key}` },
  ]);
const PAGES_TEXT = '<b>Страницы</b>\n✅ готова, 🚧 «в работе». Нажми, чтобы переключить.\nНа сайте поменяется в течение минуты.';

// ---------- входящие ----------

export async function handleUpdate(env: Env, u: Update) {
  const admins = env.ADMIN_IDS.split(',').map((s) => +s.trim());
  const from = u.message?.from?.id ?? u.callback_query?.from.id;
  if (!from || !admins.includes(from)) return; // чужим молчим
  if (u.message?.chat.type && u.message.chat.type !== 'private') return;
  if (u.callback_query) return onCallback(env, u.callback_query);
  if (u.message?.audio || u.message?.voice) return onAudio(env, u.message);
  if (u.message?.document && /^audio\//.test(u.message.document.mime_type ?? '')) return onAudio(env, u.message);
  if (u.message?.photo || u.message?.document) return onFile(env, u.message);
  if (u.message?.text) return onText(env, u.message);
}

/** Прислали картинку: если ждём фото для «Привет, это» - ставим */
async function onFile(env: Env, msg: Message) {
  const chat = msg.chat.id;
  const st = await getState(env, chat);
  if (st?.flow === 'char' || st?.flow === 'charNew') return charFile(env, msg, st);
  if (st?.flow === 'vibe' && st.field === 'cover') return onVibeCover(env, msg);
  if (!st && msg.caption) return wantPhoto(env, msg, msg.caption);
  if (st?.flow !== 'hero') return send(env, chat, 'Чтобы поставить картинку в «Привет, это» на главной, сначала /hero. Обложку для «Мой вайб» - через /vibe. Для вишлиста добавь к фото подпись с названием');
  const file = msg.document ?? msg.photo![msg.photo!.length - 1]; // у фото последний размер - самый большой
  if ((file.file_size ?? 0) > 20 * 1024 * 1024) return send(env, chat, 'Больше 20 МБ - Telegram не даёт ботам такие скачивать. Пришли поменьше.');
  const bytes = await downloadFile(env, file.file_id);
  const type = bytes && sniff(bytes);
  if (!bytes || !type) return send(env, chat, 'Не получилось прочитать картинку. Нужен JPG, PNG, WebP или GIF.');
  const name = `${shortId(10)}.${type.ext}`;
  await env.MEDIA.put(`media/${name}`, bytes, { httpMetadata: { contentType: type.mime } });
  return setHero(env, chat, name);
}

// ---------- «Мой вайб»: свой трек на главной ----------

/** Убрать файл из R2, если он больше нигде не используется (обложка могла быть фото из галереи) */
async function dropMedia(env: Env, file: string | null) {
  if (!file) return;
  const inGallery = await env.DB.prepare(`SELECT id FROM media WHERE r2_key = ?`).bind(`media/${file}`).first();
  const s = await getSettings(env);
  if (!inGallery && s.hero !== file) await env.MEDIA.delete(`media/${file}`);
}

async function vibeScreen(env: Env): Promise<[string, Keyboard]> {
  const v = (await getSettings(env)).vibe;
  if (!v)
    return [
      '<b>Мой вайб</b>\nСейчас: <i>трека нет, диск крутится без звука</i>\n\nПришли аудиофайл (MP3, M4A, OGG, FLAC, WAV, до 20 МБ). Название, исполнитель и обложка возьмутся из файла, потом можно поправить.\n\n⚠️ Только то, на что у тебя есть права: свои записи или с разрешения автора.',
      [[CANCEL_BTN]],
    ];
  return [
    `<b>Мой вайб</b>\n🎵 <b>${esc(v.title || 'Без названия')}</b>${v.artist ? ` - ${esc(v.artist)}` : ''}\n🖼 Обложка: ${v.cover ? 'своя' : 'стандартная'}\n\nЧтобы заменить трек - просто пришли новый аудиофайл.`,
    [
      [{ text: '✏️ Название', callback_data: 'vbe:title' }, { text: '✏️ Исполнитель', callback_data: 'vbe:artist' }],
      [{ text: '🖼 Обложка', callback_data: 'vbe:cover' }, ...(v.cover ? [{ text: '🗑 Обложку', callback_data: 'vbcx' }] : [])],
      [{ text: '🗑 Убрать трек', callback_data: 'vbx' }],
    ],
  ];
}

/** Убирает ID3v2-тег в начале MP3: там обычно обложка на сотни КБ, и плеер ждёт её,
 *  прежде чем начать играть. Название, исполнитель и обложка у нас и так лежат отдельно */
function stripId3(b: Uint8Array): Uint8Array {
  if (b.length < 10 || b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return b;
  const size = ((b[6] & 0x7f) << 21) | ((b[7] & 0x7f) << 14) | ((b[8] & 0x7f) << 7) | (b[9] & 0x7f);
  const end = 10 + size + (b[5] & 0x10 ? 10 : 0);
  return end < b.length ? b.subarray(end) : b;
}

/** Прислали аудио: кладём в R2 audio/ и ставим в «Мой вайб» */
async function onAudio(env: Env, msg: Message) {
  const chat = msg.chat.id;
  if (msg.voice) return send(env, chat, 'Голосовое не подойдёт - пришли трек аудиофайлом (MP3, M4A и т.п.)');
  const a = msg.audio ?? msg.document!;
  if ((a.file_size ?? 0) > 20 * 1024 * 1024) return send(env, chat, 'Больше 20 МБ - Telegram не даёт ботам такие скачивать. Сожми трек (например, в MP3 192 kbps) и пришли снова.');
  const bytes = await downloadFile(env, a.file_id);
  const type = bytes && sniffAudio(bytes);
  if (!bytes || !type) return send(env, chat, 'Не получилось прочитать аудио. Нужен MP3, M4A, OGG, FLAC или WAV.');
  const name = `${shortId(10)}.${type.ext}`;
  await env.MEDIA.put(`audio/${name}`, type.ext === 'mp3' ? stripId3(bytes) : bytes, { httpMetadata: { contentType: type.mime } });

  // обложка, вшитая в файл (Telegram отдаёт её уменьшенной копией)
  let cover: string | null = null;
  const thumbId = msg.audio?.thumbnail?.file_id;
  if (thumbId) {
    const img = await downloadFile(env, thumbId);
    const it = img && sniff(img);
    if (img && it) {
      cover = `${shortId(10)}.${it.ext}`;
      await env.MEDIA.put(`media/${cover}`, img, { httpMetadata: { contentType: it.mime } });
    }
  }

  const s = await getSettings(env);
  const old = s.vibe;
  const fileTitle = (a.file_name ?? '').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[_]+/g, ' ').trim();
  s.vibe = {
    audio: name,
    title: (msg.audio?.title ?? fileTitle).slice(0, 100),
    artist: (msg.audio?.performer ?? '').slice(0, 100),
    cover: cover ?? old?.cover ?? null,
  };
  await saveSettings(env, s);
  await clearState(env, chat);
  if (old) {
    await env.MEDIA.delete(`audio/${old.audio}`);
    if (cover && old.cover) await dropMedia(env, old.cover);
  }
  const [t, kb] = await vibeScreen(env);
  return send(env, chat, `Готово ✅ Трек на главной обновится в течение минуты.\n\n${t}`, kb);
}

async function onVibeCover(env: Env, msg: Message) {
  const chat = msg.chat.id;
  const file = msg.document ?? msg.photo![msg.photo!.length - 1];
  if ((file.file_size ?? 0) > 20 * 1024 * 1024) return send(env, chat, 'Больше 20 МБ - пришли поменьше.');
  const bytes = await downloadFile(env, file.file_id);
  const type = bytes && sniff(bytes);
  if (!bytes || !type) return send(env, chat, 'Не получилось прочитать картинку. Нужен JPG, PNG, WebP или GIF.');
  const s = await getSettings(env);
  if (!s.vibe) {
    await clearState(env, chat);
    return send(env, chat, 'Сначала пришли трек: /vibe');
  }
  const name = `${shortId(10)}.${type.ext}`;
  await env.MEDIA.put(`media/${name}`, bytes, { httpMetadata: { contentType: type.mime } });
  const old = s.vibe.cover;
  s.vibe.cover = name;
  await saveSettings(env, s);
  await clearState(env, chat);
  await dropMedia(env, old);
  const [t, kb] = await vibeScreen(env);
  return send(env, chat, `Обложка обновлена ✅\n\n${t}`, kb);
}

async function saveVibeText(env: Env, chat: number, field: 'title' | 'artist', text: string) {
  const s = await getSettings(env);
  if (!s.vibe) {
    await clearState(env, chat);
    return send(env, chat, 'Трека уже нет: /vibe');
  }
  const v = text === '-' ? '' : text.slice(0, 100);
  s.vibe[field] = v;
  await saveSettings(env, s);
  await clearState(env, chat);
  const [t, kb] = await vibeScreen(env);
  return send(env, chat, `Сохранило ✅\n\n${t}`, kb);
}

async function setHero(env: Env, chat: number, file: string | null) {
  const s = await getSettings(env);
  const old = s.hero;
  s.hero = file;
  await saveSettings(env, s);
  await clearState(env, chat);
  // старую картинку, загруженную именно для «Привет» (не из галереи), убираем из R2
  if (old && old !== file) {
    const inGallery = await env.DB.prepare(`SELECT id FROM media WHERE r2_key = ?`).bind(`media/${old}`).first();
    if (!inGallery) await env.MEDIA.delete(`media/${old}`);
  }
  return send(env, chat, file ? 'Готово ✅ Картинка в «Привет, это» обновится на главной в течение минуты.' : 'Убрало картинку из «Привет, это».');
}

async function onText(env: Env, msg: Message) {
  const chat = msg.chat.id;
  const text = msg.text!.trim();
  const [cmdRaw, ...rest] = text.split(/\s+/);
  const cmd = cmdRaw.startsWith('/') ? cmdRaw.slice(1).split('@')[0].toLowerCase() : null;
  const arg = rest.join(' ');

  if (cmd) {
    await clearState(env, chat);
    switch (cmd) {
      case 'start':
      case 'help':
        return send(env, chat, HELP);
      case 'cancel':
        return send(env, chat, 'Ок, отменило.');
      case 'status':
        return send(env, chat, await statusText(env));
      case 'maintenance': {
        const s = await getSettings(env);
        if (arg === 'on' || arg === 'off') {
          s.maintenance = arg === 'on';
          await saveSettings(env, s);
        }
        return send(env, chat, maintText(s.maintenance), maintKb(s.maintenance));
      }
      case 'pages':
      case 'page': {
        const s = await getSettings(env);
        const [key, val] = rest as [PageKey, string];
        if (key in s.pages && (val === 'live' || val === 'wip')) {
          s.pages[key] = val;
          await saveSettings(env, s);
        }
        return send(env, chat, PAGES_TEXT, pagesKb(s));
      }
      case 'now': {
        if (/^(авто|auto|off|сброс)$/i.test(arg)) {
          const s = await getSettings(env);
          s.manual = null;
          await saveSettings(env, s);
          const now = await currentNow(env, s);
          return send(env, chat, `Вернуло расписание 🔄\nСейчас: ${esc(now.ru)} <i>(${SOURCE[now.source]})</i>`);
        }
        if (arg) return saveManual(env, chat, arg);
        const [t, kb] = await nowScreen(env);
        return send(env, chat, t, kb);
      }
      case 'default': {
        if (arg) return saveDefault(env, chat, arg);
        const s = await getSettings(env);
        await setState(env, chat, { flow: 'default' });
        return send(env, chat, `По умолчанию: <b>${esc(s.now.ru)}</b> <i>/ ${esc(s.now.en)}</i>\nПоказывается, когда нет пар, ивентов, сна и праздников.\n\nНапиши новый: <i>Русский | English</i>`, [[CANCEL_BTN]]);
      }
      case 'characters':
      case 'fursuits':
        return charactersCommand(env, chat);
      case 'dates':
        return datesCommand(env, chat);
      case 'events': {
        const [t, kb] = await eventsList(env);
        return send(env, chat, t, kb);
      }
      case 'photos':
      case 'arts':
        await showViewer(env, chat, cmd === 'photos' ? 'P' : 'A', 0);
        return;
      case 'vibe': {
        const [t, kb] = await vibeScreen(env);
        return send(env, chat, t, kb);
      }
      case 'want':
        return arg ? wantText(env, chat, text.slice(cmdRaw.length)) : send(env, chat, WANT_HELP);
      case 'hero': {
        const sets = await getSettings(env);
        await setState(env, chat, { flow: 'hero' });
        return send(env, chat, `<b>Картинка в «Привет, это»</b>\nСейчас: ${sets.hero ? 'стоит' : 'нет (зелёная заглушка)'}\n\nПришли фото сюда (можно файлом, чтобы без сжатия). Или открой фото с сайта в «🔍 По одному» и нажми <b>👋 В «Привет»</b>.`, [
          ...(sets.hero ? [[{ text: '🗑 Убрать картинку', callback_data: 'hhx' }]] : []),
          [CANCEL_BTN],
        ]);
      }
      case 'home': {
        const [t, kb] = await homeScreen(env);
        return send(env, chat, t, kb);
      }
      case 'pending':
        return pendingCommand(env, chat);
      case 'rejected':
        return rejectedCommand(env, chat);
      case 'limit': {
        const s = await getSettings(env);
        const n = Number(arg);
        if (arg && Number.isInteger(n) && n >= 0 && n <= 10000) {
          s.uploadLimit = n;
          await saveSettings(env, s);
          return send(env, chat, `Лимит: <b>${n}</b> файлов в сутки с одного IP ✅${n === 0 ? '\n<i>0 = загрузки выключены.</i>' : ''}`);
        }
        return send(env, chat, `Сейчас: <b>${s.uploadLimit}</b> файлов в сутки с одного IP.\nПоменять: <code>/limit 500</code> (0 = выключить загрузки)`);
      }
      case 'addevent':
        await setState(env, chat, { flow: 'add', step: 'title', draft: {} });
        return send(env, chat, `<b>Новый ивент</b> 1/${STEPS}\n\n${ASK.title}`, [[CANCEL_BTN]]);
      default:
        return send(env, chat, 'Не знаю такую команду. /help');
    }
  }

  const st = await getState(env, chat);
  // ссылка без всякого диалога - это «хочу вот это»
  if (!st) return /https?:\/\/\S+/.test(text) ? wantText(env, chat, text) : send(env, chat, 'Выбери, что сделать: /help');
  if (st.flow === 'char' || st.flow === 'charNew') return charText(env, chat, st, text);
  if (st.flow === 'sd' || st.flow === 'sdNew') return datesText(env, chat, st, text);

  if (st.flow === 'now') return saveManual(env, chat, text);
  if (st.flow === 'default') return saveDefault(env, chat, text);
  if (st.flow === 'homeLabel') {
    const p = parsePair(text);
    if (!p) return send(env, chat, 'Пусто или слишком длинно. Напиши: <i>Русский | English</i>');
    return saveHomeSlot(env, chat, st.id, st.slot, p[0], p[1] ?? p[0]);
  }
  if (st.flow === 'hero') return send(env, chat, 'Жду картинку: пришли фото или файл. /cancel - отменить');
  if (st.flow === 'vibe') {
    if (st.field === 'cover') return send(env, chat, 'Жду картинку для обложки: пришли фото или файл. /cancel - отменить');
    return saveVibeText(env, chat, st.field, text);
  }
  if (st.flow === 'mediaEdit') return saveMediaText(env, chat, st, text);

  // разбираем ответ на текущий шаг
  const field = st.flow === 'add' ? st.step : st.field;
  let patch: Partial<EventDraft> | null = null;
  let err = '';
  if (field === 'title' || field === 'city') {
    const p = parsePair(text);
    if (!p) err = 'Пусто или слишком длинно (до 120 символов)';
    else patch = field === 'title' ? { title_ru: p[0], title_en: p[1] } : { city_ru: p[0], city_en: p[1] };
  } else if (field === 'date') {
    const d = parseDate(text);
    if (typeof d === 'string') err = d;
    else patch = d;
  } else if (field === 'venue') {
    const p = parsePair(text);
    if (!p) err = 'Пусто или слишком длинно (до 120 символов)';
    else patch = { venue_ru: p[0], venue_en: p[1] };
  } else if (field === 'url') {
    const url = parseUrl(text);
    if (!url) err = 'Нужна ссылка, которая начинается с https://';
    else patch = { url };
  } else {
    return send(env, chat, 'Тут нужно нажать кнопку выше 👆');
  }
  if (err || !patch) return send(env, chat, `${err}. Попробуй ещё раз:\n\n${ASK[field as Field]}`, [[CANCEL_BTN]]);

  if (st.flow === 'edit') {
    await updateEvent(env.DB, st.id, patch);
    await clearState(env, chat);
    const e = await getEvent(env.DB, st.id);
    if (!e) return send(env, chat, 'Ивент пропал 🤔');
    const [t, kb] = await eventScreen(env, e);
    return send(env, chat, `Сохранило ✅\n\n${t}`, kb);
  }

  // мастер добавления: следующий шаг
  const draft = { ...st.draft, ...patch };
  const next = { title: 'city', city: 'date', date: 'kind', venue: 'status' } as const;
  if (field === 'url') return confirmAdd(env, chat, draft);
  // подивент: город и тип берутся у кона, поэтому после названия сразу дата, потом место
  const inside = !!draft.parent_id;
  const step = inside && field === 'title' ? 'date' : inside && field === 'date' ? 'venue' : next[field as keyof typeof next];
  await setState(env, chat, { flow: 'add', step, draft });
  if (step === 'kind') return send(env, chat, `<b>Новый ивент</b> 4/${STEPS}\n\nЧто это?`, [...kindRow('wk:'), [CANCEL_BTN]]);
  if (step === 'status') return send(env, chat, `${wizardTitle(6, draft)}\n\nКак иду?`, [...statusRows('ws:'), [CANCEL_BTN]]);
  if (inside) {
    const skip = step === 'date' ? { text: 'В дни кона →', callback_data: 'wnodate' } : { text: 'Без места →', callback_data: 'wnovenue' };
    return send(env, chat, `<b>Новый подивент</b>\n\n${step === 'date' ? ASK_SUB_DATE : ASK.venue}`, [[skip, CANCEL_BTN]]);
  }
  return send(env, chat, `<b>Новый ивент</b> ${step === 'city' ? 2 : 3}/${STEPS}\n\n${ASK[step]}`, [[CANCEL_BTN]]);
}

// ---------- плитки «Фурсьюты» на главной ----------

const SLOT = ['1️⃣', '2️⃣', '3️⃣'];

async function homeScreen(env: Env): Promise<[string, Keyboard]> {
  const s = await getSettings(env);
  const lines = s.home.map((x, i) => `${SLOT[i]} ${x ? `${esc(x.ru || 'без подписи')} <i>(${x.id})</i>` : '<i>само: закреплённое или свежее фото</i>'}`);
  const kb: Keyboard = s.home.flatMap((x, i) => (x ? [[{ text: `❌ Освободить ${i + 1}`, callback_data: `hc:${i}` }]] : []));
  return [
    `<b>Карточка «Фурсьюты» на главной</b>\n\n${lines.join('\n')}\n\nЧтобы поставить фото: открой его в «🔍 По одному» и нажми <b>🏠 На главную</b>.`,
    kb,
  ];
}

async function saveHomeSlot(env: Env, chat: number, id: string, slot: number, ru: string, en: string) {
  const s = await getSettings(env);
  s.home[slot] = { id, ru, en };
  await saveSettings(env, s);
  await clearState(env, chat);
  return send(env, chat, `Готово ✅ Плитка ${slot + 1}${ru ? `: <b>${esc(ru)}</b>` : ' без подписи'}. На главной - в течение минуты.\n/home - все три`);
}

// ---------- название / подпись / автор у фото и арта ----------

const MEDIA_ASK = {
  title: 'Название (на сайте - заголовок под картинкой):\n<i>Русское | English</i>, например <code>Скетч на коне | Con sketch</code>',
  caption: 'Подпись (текст в окне просмотра):\n<i>Русская | English</i>',
  author: 'Автор: ник и ссылка через пробел, например\n<code>@artist_two https://x.com/artist_two</code>\nСсылка необязательна, но только https://',
  date: 'Дата: <code>14.11.2026</code> или <code>2026-11-14</code>',
};

async function saveMediaText(env: Env, chat: number, st: Extract<State, { flow: 'mediaEdit' }>, text: string) {
  const clear = text.trim() === '-';
  let sql: string;
  let args: (string | null)[];
  if (st.field === 'date') {
    const d = clear ? null : parseDay(text.trim());
    if (!clear && (!d || d > new Date(Date.now() + 864e5).toISOString().slice(0, 10))) return send(env, chat, 'Не понял дату (и она не может быть в будущем). Ещё раз:', [[CANCEL_BTN]]);
    const kind = await env.DB.prepare(`SELECT kind FROM media WHERE id = ?`).bind(st.id).first<string>('kind');
    sql = `UPDATE media SET ${kind === 'art' ? 'created_date' : 'taken_date'} = ? WHERE id = ?`;
    args = [d];
  } else if (st.field === 'author') {
    const parts = text.trim().split(/\s+/);
    const url = parts.length > 1 ? parseUrl(parts[parts.length - 1]) : null;
    if (parts.length > 1 && !url && /^\w+:\/\//.test(parts[parts.length - 1])) return send(env, chat, 'Ссылка должна начинаться с https://. Ещё раз:', [[CANCEL_BTN]]);
    const name = (url ? parts.slice(0, -1) : parts).join(' ').slice(0, 80);
    sql = `UPDATE media SET person_name = ?, person_url = ?, person_id = NULL WHERE id = ?`;
    args = clear ? [null, null] : [name, url];
  } else {
    const p = clear ? null : parsePair(text);
    if (!clear && !p) return send(env, chat, 'Пусто или слишком длинно (до 120 символов). Ещё раз:', [[CANCEL_BTN]]);
    sql = `UPDATE media SET ${st.field}_ru = ?, ${st.field}_en = ? WHERE id = ?`;
    args = p ? [p[0], p[1]] : [null, null];
  }
  await env.DB.prepare(sql).bind(...args, st.id).run();
  await clearState(env, chat);
  if (st.scope) await refreshViewerText(env, chat, st.msgId, st.scope, st.id).catch(() => {});
  return send(env, chat, `Сохранило ✅${clear ? ' (очищено)' : ''} На сайте - в течение минуты.`);
}

async function saveManual(env: Env, chat: number, text: string) {
  const m = parseManual(text);
  if (!m) return send(env, chat, 'Пусто или слишком длинно. Пример: <code>/now Гуляю | Walking 2ч</code>');
  const s = await getSettings(env);
  s.manual = m;
  await saveSettings(env, s);
  await clearState(env, chat);
  return send(
    env, chat,
    `Поставило ✅ <b>${esc(m.ru)}</b> <i>/ ${esc(m.en)}</i>\n${untilText(m.until)}${m.en === m.ru && !text.includes('|') ? '\n<i>Английского не было, на /en тот же текст.</i>' : ''}`,
    [[{ text: '🔄 Вернуть расписание', callback_data: 'nowauto' }]],
  );
}

async function saveDefault(env: Env, chat: number, text: string) {
  const p = parsePair(text);
  if (!p) return send(env, chat, 'Пусто или слишком длинно. Напиши: <i>Русский | English</i>');
  const s = await getSettings(env);
  s.now = { ru: p[0], en: p[1] ?? p[0] };
  await saveSettings(env, s);
  await clearState(env, chat);
  return send(env, chat, `Статус по умолчанию обновило ✅\n<b>${esc(s.now.ru)}</b> <i>/ ${esc(s.now.en)}</i>`);
}

async function confirmAdd(env: Env, chat: number, draft: EventDraft, msg?: Message) {
  await setState(env, chat, { flow: 'add', step: 'confirm', draft });
  const parent = draft.parent_id ? await getEvent(env.DB, draft.parent_id) : null;
  const text = `<b>Проверь</b> 👇\n\n${eventCard(draft, parent)}`;
  const kb: Keyboard = [[{ text: '✅ Сохранить', callback_data: 'wsave' }, CANCEL_BTN]];
  return msg ? edit(env, msg, text, kb) : send(env, chat, text, kb);
}

async function onCallback(env: Env, cb: CallbackQuery) {
  const msg = cb.message;
  const data = cb.data ?? '';
  if (!msg) return answer(env, cb);
  const chat = msg.chat.id;
  const [kind, a, b] = data.split(':');
  if (kind === 'ch') return charCallback(env, cb);
  if (kind === 'sd') return datesCallback(env, cb);
  if (kind === 'gb') return guestbookCallback(env, cb);

  switch (kind) {
    case 'wx':
      return wantDelete(env, cb, a);
    case 'x':
      await clearState(env, chat);
      await answer(env, cb, 'Отменило');
      return edit(env, msg, '<i>Отменено</i>');

    case 'nowauto': {
      const s = await getSettings(env);
      s.manual = null;
      await saveSettings(env, s);
      await answer(env, cb, 'Вернуло расписание');
      const [t, kb] = await nowScreen(env);
      return edit(env, msg, t, kb);
    }

    case 'mt': {
      const s = await getSettings(env);
      s.maintenance = a === 'on';
      await saveSettings(env, s);
      await answer(env, cb, s.maintenance ? 'Сайт закрыт' : 'Сайт открыт');
      return edit(env, msg, maintText(s.maintenance), maintKb(s.maintenance));
    }

    case 'pg': {
      const s = await getSettings(env);
      const key = a as PageKey;
      if (!(key in s.pages)) return answer(env, cb);
      s.pages[key] = s.pages[key] === 'wip' ? 'live' : 'wip';
      await saveSettings(env, s);
      await answer(env, cb, `${PAGE_NAMES[key]}: ${s.pages[key] === 'wip' ? 'в работе' : 'готова'}`);
      return edit(env, msg, PAGES_TEXT, pagesKb(s));
    }

    case 'el': {
      await answer(env, cb);
      const [t, kb] = await eventsList(env);
      return edit(env, msg, t, kb);
    }

    case 'ea':
      await answer(env, cb);
      if (a) {
        const p = await getEvent(env.DB, a);
        if (!p) return send(env, chat, 'Ивент не найден, /events');
        await setState(env, chat, { flow: 'add', step: 'title', draft: { parent_id: p.id, city_ru: p.city_ru, city_en: p.city_en } });
        return send(env, chat, `<b>Новый подивент</b>\nвнутри: ${esc(p.title_ru)}\n\n${ASK.title}`, [[CANCEL_BTN]]);
      }
      await setState(env, chat, { flow: 'add', step: 'title', draft: {} });
      return send(env, chat, `<b>Новый ивент</b> 1/${STEPS}\n\n${ASK.title}`, [[CANCEL_BTN]]);

    case 'wnodate': {
      const st = await getState(env, chat);
      if (st?.flow !== 'add' || !st.draft.parent_id) return answer(env, cb, 'Это уже неактуально');
      await answer(env, cb);
      await setState(env, chat, { flow: 'add', step: 'venue', draft: st.draft });
      return edit(env, msg, `<b>Новый подивент</b>\n\n${ASK.venue}`, [[{ text: 'Без места →', callback_data: 'wnovenue' }, CANCEL_BTN]]);
    }

    case 'ev': {
      await answer(env, cb);
      const e = await getEvent(env.DB, a);
      return e ? edit(env, msg, ...(await eventScreen(env, e))) : edit(env, msg, 'Ивент не найден, /events');
    }

    case 'es': {
      await updateEvent(env.DB, a, { status: b as Status });
      const e = await getEvent(env.DB, a);
      await answer(env, cb, statusLabel(b));
      return e && edit(env, msg, ...(await eventScreen(env, e)));
    }

    case 'ef': {
      await answer(env, cb);
      await setState(env, chat, { flow: 'edit', id: a, field: b as Field });
      return send(env, chat, ASK[b as Field], [[CANCEL_BTN]]);
    }

    case 'ed': {
      const e = await getEvent(env.DB, a);
      if (!e) return answer(env, cb, 'Уже удалён');
      const photos = await env.DB.prepare(`SELECT count(*) AS n FROM media WHERE event_id = ? AND status != 'deleted'`).bind(a).first<number>('n');
      const subs = await env.DB.prepare(`SELECT count(*) AS n FROM events WHERE parent_id = ?`).bind(a).first<number>('n');
      await answer(env, cb);
      return edit(env, msg, `Удалить <b>${esc(e.title_ru)}</b>?${photos ? `\n\nУ него ${photos} фото - они останутся, просто без ивента.` : ''}${subs ? '\n\nПодивенты станут отдельными ивентами.' : ''}`, [
        [{ text: '🗑 Да, удалить', callback_data: `edok:${a}` }, { text: 'Нет', callback_data: `ev:${a}` }],
      ]);
    }

    case 'edok':
      await deleteEvent(env.DB, a);
      await answer(env, cb, 'Удалено');
      return edit(env, msg, '🗑 Ивент удалён. /events');

    case 'ws': {
      const st = await getState(env, chat);
      if (st?.flow !== 'add') return answer(env, cb, 'Это уже неактуально');
      await answer(env, cb);
      const draft = { ...st.draft, status: a as Status };
      await setState(env, chat, { flow: 'add', step: 'url', draft });
      return edit(env, msg, `${wizardTitle(7, draft)}\n\nСтатус: ${statusLabel(a)}\n\n${ASK.url}`, [[{ text: 'Без ссылки →', callback_data: 'wnourl' }, CANCEL_BTN]]);
    }

    case 'wk': {
      const st = await getState(env, chat);
      if (st?.flow !== 'add') return answer(env, cb, 'Это уже неактуально');
      await answer(env, cb);
      await setState(env, chat, { flow: 'add', step: 'venue', draft: { ...st.draft, kind: a as Kind } });
      return edit(env, msg, `${wizardTitle(5, st.draft)}\n\nТип: ${kindLabel(a)}\n\n${ASK.venue}`, [[{ text: 'Без места →', callback_data: 'wnovenue' }, CANCEL_BTN]]);
    }

    case 'wnovenue': {
      const st = await getState(env, chat);
      if (st?.flow !== 'add') return answer(env, cb, 'Это уже неактуально');
      await answer(env, cb);
      await setState(env, chat, { flow: 'add', step: 'status', draft: { ...st.draft, venue_ru: null, venue_en: null } });
      return edit(env, msg, `${wizardTitle(6, st.draft)}\n\nКак иду?`, [...statusRows('ws:'), [CANCEL_BTN]]);
    }

    case 'ek':
      await answer(env, cb);
      return api(env, 'editMessageReplyMarkup', {
        chat_id: chat, message_id: msg.message_id,
        reply_markup: { inline_keyboard: [...kindRow(`ekk:${a}:`), [{ text: '← Назад', callback_data: `ev:${a}` }]] },
      });

    case 'ekk': {
      await updateEvent(env.DB, a, { kind: b as Kind });
      const e = await getEvent(env.DB, a);
      await answer(env, cb, kindLabel(b));
      return e && edit(env, msg, ...(await eventScreen(env, e)));
    }

    case 'et': {
      const field = b as 'title' | 'caption' | 'author' | 'date';
      const row = await env.DB.prepare(`SELECT kind, title_ru, title_en, caption_ru, caption_en, person_name, person_url, taken_date, created_date, batch_id FROM media WHERE id = ?`).bind(a).first<Record<string, string | null>>();
      if (!row) return answer(env, cb, 'Файл не найден');
      await answer(env, cb);
      const inViewer = !!(msg.photo || msg.document);
      await setState(env, chat, { flow: 'mediaEdit', id: a, field, msgId: msg.message_id, scope: inViewer ? scopeOf(msg, row.batch_id) : null });
      const cur = field === 'date'
        ? (row.kind === 'art' ? row.created_date : row.taken_date)?.split('-').reverse().join('.') ?? ''
        : field === 'author'
        ? [row.person_name, row.person_url].filter(Boolean).join(' ')
        : [row[`${field}_ru`], row[`${field}_en`]].filter(Boolean).join(' | ');
      return send(env, chat, `${MEDIA_ASK[field]}\n\nСейчас: ${cur ? `<code>${esc(cur)}</code>` : '<i>пусто</i>'}\n<code>-</code> - очистить`, [[CANCEL_BTN]]);
    }

    case 'hh': {
      const row = await env.DB.prepare(`SELECT r2_key FROM media WHERE id = ? AND status = 'published'`).bind(a).first<{ r2_key: string | null }>();
      if (!row?.r2_key) return answer(env, cb, 'Сначала прими фото');
      await answer(env, cb, 'Ставлю в «Привет»');
      return setHero(env, chat, row.r2_key.split('/').pop()!);
    }

    case 'hhx':
      await answer(env, cb);
      return setHero(env, chat, null);

    case 'vbe': {
      const field = a as 'title' | 'artist' | 'cover';
      const v = (await getSettings(env)).vibe;
      if (!v) return answer(env, cb, 'Трека нет');
      await setState(env, chat, { flow: 'vibe', field });
      await answer(env, cb);
      if (field === 'cover') return send(env, chat, 'Пришли картинку для обложки (квадратная смотрится лучше всего).', [[CANCEL_BTN]]);
      const cur = field === 'title' ? v.title : v.artist;
      return send(env, chat, `${field === 'title' ? 'Новое название трека' : 'Исполнитель'}?\n\nСейчас: ${cur ? `<code>${esc(cur)}</code>` : '<i>пусто</i>'}${field === 'artist' ? '\n<code>-</code> - убрать' : ''}`, [[CANCEL_BTN]]);
    }

    case 'vbcx': {
      const s = await getSettings(env);
      if (s.vibe?.cover) {
        const old = s.vibe.cover;
        s.vibe.cover = null;
        await saveSettings(env, s);
        await dropMedia(env, old);
      }
      await answer(env, cb, 'Обложка стандартная');
      const [t, kb] = await vibeScreen(env);
      return edit(env, msg, t, kb);
    }

    case 'vbx': {
      const s = await getSettings(env);
      const old = s.vibe;
      s.vibe = null;
      await saveSettings(env, s);
      if (old) {
        await env.MEDIA.delete(`audio/${old.audio}`);
        await dropMedia(env, old.cover);
      }
      await answer(env, cb, 'Убрало трек');
      const [t, kb] = await vibeScreen(env);
      return edit(env, msg, t, kb);
    }

    case 'hm': {
      const sets = await getSettings(env);
      await answer(env, cb);
      return api(env, 'editMessageReplyMarkup', {
        chat_id: chat, message_id: msg.message_id,
        reply_markup: { inline_keyboard: [
          ...navRows(msg),
          sets.home.map((x, i) => ({ text: `${SLOT[i]} ${x ? (x.ru || 'фото').slice(0, 14) : 'пусто'}`, callback_data: `hms:${a}:${i}` })),
          [{ text: '← Назад', callback_data: `ivb:${a}` }],
        ] },
      });
    }

    case 'hms': {
      const row = await env.DB.prepare(`SELECT caption_ru, caption_en FROM media WHERE id = ?`).bind(a).first<{ caption_ru: string | null; caption_en: string | null }>();
      await answer(env, cb);
      await setState(env, chat, { flow: 'homeLabel', id: a, slot: +b });
      const hint = row?.caption_ru ? `\nПодпись фото: <code>${esc(row.caption_ru)}${row.caption_en ? ` | ${esc(row.caption_en)}` : ''}</code>` : '';
      return send(env, chat, `Подпись на плитке ${+b + 1}: <i>Русский | English</i>\nНапример: <code>На байке | On the bike</code>${hint}`, [
        [{ text: 'Без подписи', callback_data: `hml:${a}:${b}` }, CANCEL_BTN],
      ]);
    }

    case 'hml':
      await answer(env, cb);
      return saveHomeSlot(env, chat, a, +b, '', '');

    case 'hc': {
      const sets = await getSettings(env);
      sets.home[+a] = null;
      await saveSettings(env, sets);
      await answer(env, cb, 'Освобождено');
      const [t, kb] = await homeScreen(env);
      return edit(env, msg, t, kb);
    }

    case 'wnourl': {
      const st = await getState(env, chat);
      if (st?.flow !== 'add') return answer(env, cb, 'Это уже неактуально');
      await answer(env, cb);
      return confirmAdd(env, chat, { ...st.draft, url: null }, msg);
    }

    case 'wsave': {
      const st = await getState(env, chat);
      if (st?.flow !== 'add' || st.step !== 'confirm') return answer(env, cb, 'Это уже неактуально');
      const id = await insertEvent(env.DB, st.draft);
      await clearState(env, chat);
      await answer(env, cb, 'Сохранено');
      const [t, kb] = await eventScreen(env, (await getEvent(env.DB, id))!);
      return edit(env, msg, `Добавило ✅ На сайте появится в течение минуты.\n\n${t}`, kb);
    }

    default:
      if (await mediaCallback(env, cb, kind, a, b)) return;
      return answer(env, cb);
  }
}
