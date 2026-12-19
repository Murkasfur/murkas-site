// Общие кусочки админки: формы, сообщения после действия, настройки, файлы.
// Схема страниц: GET показывает, POST с полем _action что-то меняет
// и сразу уводит обратно (303), сообщение «Сохранило» едет в куке на один показ.
import { env } from 'cloudflare:workers';
import type { AstroGlobal } from 'astro';
import { SETTINGS_KEY, mergeSettings, type Settings } from '../settings-core';
import { sniff, shortId } from '../media-core';

export type Flash = { ok?: boolean; text: string; /** куда вернуться после действия (по умолчанию та же страница) */ to?: string };
const FLASH = 'adm_flash';

/** Свежие настройки, без минутного кэша - в админке нужно видеть, что только что сохранил */
export const loadSettings = async (): Promise<Settings> => mergeSettings(await env.SETTINGS.get(SETTINGS_KEY, { type: 'json' }));
export const saveSettings = (s: Settings) => env.SETTINGS.put(SETTINGS_KEY, JSON.stringify(s));
export async function patchSettings(fn: (s: Settings) => void) {
  const s = await loadSettings();
  fn(s);
  await saveSettings(s);
  return s;
}

/** Строка из формы: обрезанная, пустая = null */
export const str = (f: FormData, k: string, max = 2000): string | null => {
  const v = f.get(k);
  if (typeof v !== 'string') return null;
  const t = v.replace(/\r\n/g, '\n').trim();
  return t ? t.slice(0, max) : null;
};
export const num = (f: FormData, k: string): number | null => {
  const v = str(f, k, 20);
  return v != null && /^-?\d+$/.test(v) ? Number(v) : null;
};
export const file = (f: FormData, k: string): File | null => {
  const v = f.get(k);
  return v instanceof File && v.size > 0 ? v : null;
};

/** Запомнить сообщение и вернуть редирект на ту же (или другую) страницу */
export function done(Astro: AstroGlobal, flash: Flash | string, to?: string) {
  const f: Flash = typeof flash === 'string' ? { ok: true, text: flash } : { ok: true, ...flash };
  to ??= f.to;
  delete f.to;
  Astro.cookies.set(FLASH, JSON.stringify(f), { path: '/admin', httpOnly: true, secure: import.meta.env.PROD, sameSite: 'strict', maxAge: 60 });
  return Astro.redirect(to ?? Astro.url.pathname + Astro.url.search, 303);
}
export const fail = (Astro: AstroGlobal, text: string, to?: string) => done(Astro, { ok: false, text }, to);

export function takeFlash(Astro: AstroGlobal): Flash | null {
  const c = Astro.cookies.get(FLASH)?.value;
  if (!c) return null;
  Astro.cookies.delete(FLASH, { path: '/admin' });
  try {
    return JSON.parse(c) as Flash;
  } catch {
    return null;
  }
}

/**
 * Обработчик POST для страницы: (action, form) -> редирект.
 * Ошибки ловятся и показываются сообщением, а не белым экраном.
 */
export async function handlePost(Astro: AstroGlobal, actions: Record<string, (f: FormData, arg: string) => Promise<Response | Flash | string>>) {
  if (Astro.request.method !== 'POST') return null;
  let f: FormData;
  try {
    f = await Astro.request.formData();
  } catch {
    return fail(Astro, 'Не получилось прочитать форму');
  }
  // скрытое поле _action - действие формы по умолчанию; кнопка с name="_action" стоит в форме позже и перекрывает его.
  // Если кнопка снаружи формы (form="…", например в шапке), она в данных оказывается раньше скрытого поля,
  // поэтому у такой формы действие по умолчанию лежит в _default и используется, только если кнопки нет.
  // «send:telegram» = действие send с аргументом telegram
  const [a, arg = ''] = String(f.getAll('_action').pop() ?? f.get('_default') ?? '').split(':');
  const fn = actions[a];
  if (!fn) return fail(Astro, `Неизвестное действие: ${a || 'пусто'}`);
  try {
    const r = await fn(f, arg);
    return r instanceof Response ? r : done(Astro, r);
  } catch (err) {
    console.error('admin action failed', a, err);
    return fail(Astro, `Ошибка: ${err instanceof Error ? err.message : String(err)}`);
  }
}

// ---------- файлы ----------

const MAX_IMAGE = 25 * 1024 * 1024;

/** Картинка из формы -> R2 media/<id>.<ext>. Возвращает имя файла */
export async function putImage(f: File): Promise<string> {
  if (f.size > MAX_IMAGE) throw new Error('Картинка больше 25 МБ');
  const bytes = new Uint8Array(await f.arrayBuffer());
  const type = sniff(bytes);
  if (!type) throw new Error('Нужен JPG, PNG, WebP или GIF');
  const name = `${shortId(10)}.${type.ext}`;
  await env.MEDIA.put(`media/${name}`, bytes, { httpMetadata: { contentType: type.mime } });
  return name;
}

/** Убрать картинку из R2, если она не из галереи и больше нигде не стоит (как у бота) */
export async function dropImage(name: string | null | undefined, s?: Settings) {
  if (!name) return;
  const inGallery = await env.DB.prepare(`SELECT id FROM media WHERE r2_key = ?`).bind(`media/${name}`).first();
  if (inGallery) return;
  const st = s ?? (await loadSettings());
  if (st.hero === name || st.vibe?.cover === name) return;
  const inChars = await env.DB.prepare(
    `SELECT 1 FROM characters WHERE hero_file = ?1 OR ref_file = ?1
     UNION SELECT 1 FROM looks WHERE cover_file = ?1 OR angle_front = ?1 OR angle_side = ?1 OR angle_back = ?1 OR angle_motion = ?1 LIMIT 1`,
  ).bind(name).first();
  if (inChars) return;
  await env.MEDIA.delete(`media/${name}`);
}

// ---------- форматирование ----------

export const TZ = 'America/Toronto';
export const fmtDateTime = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('ru-RU', { timeZone: TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};
const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
export const fmtDay = (d: string | null | undefined) => {
  if (!d) return '';
  const [y, m, dd] = d.split('-').map(Number);
  return `${dd} ${MONTHS[m - 1]} ${y}`;
};
export const torontoToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
export const size = (b: number) =>
  b < 1024 ** 2 ? `${Math.max(1, Math.round(b / 1024))} КБ` : b < 1024 ** 3 ? `${(b / 1024 ** 2).toFixed(1)} МБ` : `${(b / 1024 ** 3).toFixed(2)} ГБ`;

/** Убирает ID3v2-тег в начале MP3 (там обычно обложка на сотни КБ) - так же делает бот */
export function stripId3(b: Uint8Array): Uint8Array {
  if (b.length < 10 || b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return b;
  const sz = ((b[6] & 0x7f) << 21) | ((b[7] & 0x7f) << 14) | ((b[8] & 0x7f) << 7) | (b[9] & 0x7f);
  const end = 10 + sz + (b[5] & 0x10 ? 10 : 0);
  return end < b.length ? b.subarray(end) : b;
}

/** Оставить из списка значений только разрешённые */
export const oneOf = <T extends string>(v: string | null, list: readonly T[]): T | null => (v && (list as readonly string[]).includes(v) ? (v as T) : null);

/** '2026-12-20T18:30' (время Торонто, из поля datetime-local) -> миллисекунды UTC, с учётом летнего времени */
export function torontoToUtc(local: string): number {
  const guess = Date.parse(`${local}:00Z`);
  if (Number.isNaN(guess)) return NaN;
  const offset = (at: number) => {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
        .formatToParts(at).map((x) => [x.type, x.value]),
    );
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - at;
  };
  let t = guess - offset(guess);
  t = guess - offset(t);
  return t;
}
