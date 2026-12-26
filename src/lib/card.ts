// Визитка murkas.net/go: какой ивент показать и файл контакта (vCard).
import { env } from 'cloudflare:workers';
import type { EventItem } from '../data/mock';
import { loc } from '../data/mock';
import type { Lang } from '../i18n/ui';
import { toronto } from './now-core';
import type { Social } from './socials-core';

export const CARD_URL = 'https://murkas.net/go';

/** Язык визитки: ?lang=ru|en, иначе первый язык телефона. Ссылка одна на всех, поэтому /ru/go нет */
export function cardLang(url: URL, request: Request): Lang {
  const q = url.searchParams.get('lang');
  if (q === 'ru' || q === 'en') return q;
  return /^\s*(ru|uk|be|kk)\b/i.test(request.headers.get('accept-language') ?? '') ? 'ru' : 'en';
}

const SKIP = new Set(['cant', 'missed']);

/** Ивент, который идёт сегодня, а если такого нет - ближайший. days: 0 = сегодня, null = точной даты ещё нет */
export function cardEvent(events: EventItem[], at = new Date()): { event: EventItem; days: number | null } | null {
  const { date } = toronto(at);
  const key = (e: EventItem) => e.start ?? e.sortKey ?? '9999';
  const event = events
    .filter((e) => !SKIP.has(e.status) && (e.start ? (e.end ?? e.start) : key(e)) >= date)
    .sort((a, b) => key(a).localeCompare(key(b)))[0];
  if (!event) return null;
  const days = event.start ? Math.max(0, Math.round((Date.parse(event.start) - Date.parse(date)) / 864e5)) : null;
  return { event, days };
}

// ---------- vCard 3.0: её понимают и iPhone, и Android ----------

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');

/** Строки длиннее 75 байт переносятся с пробелом в начале. Режем по символам, чтобы не разорвать кириллицу */
function fold(line: string) {
  const enc = new TextEncoder();
  let out = '';
  let n = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (n + b > 74) {
      out += '\r\n ';
      n = 1;
    }
    out += ch;
    n += b;
  }
  return out;
}

export function vcard(o: { lang: Lang; email: string; socials: Social[]; event: EventItem | null; photo: { type: string; base64: string } | null }) {
  const links = o.socials.filter((s) => s.href?.startsWith('https://'));
  const nicks = o.socials.filter((s) => s.copy).map((s) => `${s.label}: ${s.copy}`);
  // В заметке остаётся, где познакомились: через месяц по имени «Arbyss» это уже не вспомнить
  const met = o.event ? `${o.lang === 'ru' ? 'Познакомились:' : 'Met at'} ${loc(o.event.title, o.lang)}, ${toronto(new Date()).date}` : null;
  const note = [met, ...nicks].filter(Boolean).join('\n');
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    'N:;Arbyss;;;',
    'FN:Arbyss (Murkas)',
    'NICKNAME:Murkas',
    `EMAIL;TYPE=INTERNET:${esc(o.email)}`,
    'URL:https://murkas.net',
    ...links.flatMap((s, i) => [`item${i + 1}.URL:${s.href}`, `item${i + 1}.X-ABLabel:${esc(s.label)}`]),
    note && `NOTE:${esc(note)}`,
    o.photo && `PHOTO;ENCODING=b;TYPE=${o.photo.type}:${o.photo.base64}`,
    'END:VCARD',
  ];
  return `${lines.filter((l): l is string => !!l).map(fold).join('\r\n')}\r\n`;
}

type Images = { input(s: ReadableStream): { transform(o: object): { output(o: object): Promise<{ response(): Response }> } } };

/** Фото из «Привет, это» маленьким JPEG внутрь контакта. Не вышло - контакт просто без фото */
export async function cardPhoto(hero: string | null): Promise<{ type: string; base64: string } | null> {
  const images = (env as unknown as { IMAGES?: Images }).IMAGES;
  if (!hero || !images) return null;
  try {
    const obj = await env.MEDIA.get(`media/${hero}`);
    if (!obj) return null;
    const out = await images.input(obj.body).transform({ width: 320, height: 320, fit: 'cover' }).output({ format: 'image/jpeg', quality: 80 });
    const buf = new Uint8Array(await out.response().arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 8192) bin += String.fromCharCode(...buf.subarray(i, i + 8192));
    return { type: 'JPEG', base64: btoa(bin) };
  } catch (err) {
    console.error('cardPhoto failed', err);
    return null;
  }
}
