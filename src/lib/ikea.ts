// Страница «Все ИКЕА мира» (/ikea): список магазинов и мои отметки.
// Магазины лежат в src/data/ikea-stores.json (собраны из ikea.com, OSM и All the Places, декабрь 2026).
// Отметки «был» / «хочу» хранятся одним JSON в KV SETTINGS (ключ `ikea`),
// меняются прямо на странице после ввода ключа IKEA_TOKEN (секрет воркера).
import { env } from 'cloudflare:workers';
import storesJson from '../data/ikea-stores.json';

export type IkeaStore = {
  id: string;
  /** Название магазина (латиницей), nr - по-русски, если есть */
  n: string;
  nr?: string;
  /** Город, cr - по-русски, если есть */
  c: string;
  cr?: string;
  /** Код страны ISO, заглавными */
  cc: string;
  la: number;
  lo: number;
  /** S = большой магазин, s = маленький формат (city store, shop) */
  t: 'S' | 's';
  /** Год открытия */
  o?: string;
  /** Страница магазина на сайте IKEA */
  u?: string;
  /** 1 = закрыт (Россия, март 2022) */
  x?: 1;
};

/** v = был, w = хочу; d = дата визита YYYY-MM-DD (необязательно) */
export type IkeaMark = { s: 'v' | 'w'; d?: string };
export type IkeaMarks = Record<string, IkeaMark>;

export const IKEA_KEY = 'ikea';
export const stores = storesJson as IkeaStore[];
const ids = new Set(stores.map((s) => s.id));
export const isStoreId = (id: unknown): id is string => typeof id === 'string' && ids.has(id);

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Чистит то, что лежит в KV: только известные магазины и правильные значения */
export function cleanMarks(raw: unknown): IkeaMarks {
  const out: IkeaMarks = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, m] of Object.entries(raw as Record<string, unknown>)) {
    if (!isStoreId(id) || !m || typeof m !== 'object') continue;
    const { s, d } = m as Partial<IkeaMark>;
    if (s !== 'v' && s !== 'w') continue;
    out[id] = s === 'v' && typeof d === 'string' && DATE.test(d) ? { s, d } : { s };
  }
  return out;
}

/** fresh = читать без кэша (для записи), иначе Worker держит значение до 30 с */
export async function getMarks(fresh = false): Promise<IkeaMarks> {
  try {
    const raw = await env.SETTINGS.get(IKEA_KEY, fresh ? { type: 'json' } : { type: 'json', cacheTtl: 30 });
    return cleanMarks(raw);
  } catch (err) {
    console.error('getMarks failed', err);
    return {};
  }
}

export async function saveMarks(marks: IkeaMarks) {
  await env.SETTINGS.put(IKEA_KEY, JSON.stringify(marks));
}

/** Сравнение ключа без утечки по времени */
export function checkToken(header: string | null): boolean {
  const token = (env as unknown as { IKEA_TOKEN?: string }).IKEA_TOKEN;
  if (!token || token.length < 16 || !header?.startsWith('Bearer ')) return false;
  const a = new TextEncoder().encode(header.slice(7).trim());
  const b = new TextEncoder().encode(token);
  let diff = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) diff |= (a[i] ?? 0) ^ b[i];
  return diff === 0;
}
