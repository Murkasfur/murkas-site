// Страница «Где я был» (/countries): страны мира и мои отметки.
// Список стран - src/data/countries.json (world-countries), границы для карты -
// public/data/world.json (Natural Earth 1:50m из world-atlas, упрощены через mapshaper).
// Отметки лежат одним JSON в KV SETTINGS (ключ `countries`), ключ для правки тот же, что у ИКЕА: IKEA_TOKEN.
import { env } from 'cloudflare:workers';
import listJson from '../data/countries.json';

export type Country = {
  /** ISO 3166-1 alpha-2 */
  a: string;
  /** Часть света: Africa, Americas, Asia, Europe, Oceania, Antarctic */
  r: string;
  /** 1 = независимая страна (194 штуки), 0 = территория */
  s: 0 | 1;
  /** Центр страны [lat, lng] */
  ll: [number, number];
  /** 1 = на карте нет контура (слишком маленькая), рисуем точкой */
  p?: 1;
};

/** v = был, l = жил, w = хочу */
export type CountryMark = 'v' | 'l' | 'w';
export type CountryMarks = Record<string, CountryMark>;

export const COUNTRIES_KEY = 'countries';
export const countries = listJson as Country[];
const codes = new Set(countries.map((c) => c.a));
export const isCountry = (a: unknown): a is string => typeof a === 'string' && codes.has(a);
export const isMark = (m: unknown): m is CountryMark => m === 'v' || m === 'l' || m === 'w';

export function cleanCountryMarks(raw: unknown): CountryMarks {
  const out: CountryMarks = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [a, m] of Object.entries(raw as Record<string, unknown>)) if (isCountry(a) && isMark(m)) out[a] = m;
  return out;
}

export async function getCountryMarks(fresh = false): Promise<CountryMarks> {
  try {
    const raw = await env.SETTINGS.get(COUNTRIES_KEY, fresh ? { type: 'json' } : { type: 'json', cacheTtl: 30 });
    return cleanCountryMarks(raw);
  } catch (err) {
    console.error('getCountryMarks failed', err);
    return {};
  }
}

export async function saveCountryMarks(marks: CountryMarks) {
  await env.SETTINGS.put(COUNTRIES_KEY, JSON.stringify(marks));
}
