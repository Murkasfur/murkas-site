import { isTheme } from './backdrop-core';
// Сезонный фон на стороне сайта: настройки из KV + важные даты и идущий ивент из D1.
import { env } from 'cloudflare:workers';
import { toronto } from './now-core';
import { BACKDROP_KEY, mergeBackdrop, resolveTheme, type BackdropSettings, type BackdropTheme, type DateRow, type Density } from './backdrop-core';

export type Backdrop = { theme: BackdropTheme | null; paws: boolean; density: Density };

/** Без минутного кэша - для админки */
export const loadBackdrop = async (): Promise<BackdropSettings> => mergeBackdrop(await env.SETTINGS.get(BACKDROP_KEY, { type: 'json' }));
export const saveBackdrop = (s: BackdropSettings) => env.SETTINGS.put(BACKDROP_KEY, JSON.stringify(s));

async function build(today: string): Promise<Backdrop> {
  const settings = mergeBackdrop(await env.SETTINGS.get(BACKDROP_KEY, { type: 'json', cacheTtl: 60 }));
  const [dates, going] = await env.DB.batch([
    env.DB.prepare(`SELECT month, day, icon FROM special_dates WHERE day IS NOT NULL`),
    env.DB.prepare(
      `SELECT 1 FROM events WHERE start_date <= ?1 AND coalesce(end_date, start_date) >= ?1
       AND status IN ('full', 'partial', 'nosuit', 'went') LIMIT 1`,
    ).bind(today),
  ]);
  return { theme: resolveTheme(today, settings, dates.results as DateRow[]), paws: going.results.length > 0, density: settings.density };
}

// Фон нужен каждой странице, а меняется редко: держим ответ минуту в памяти воркера
let cache: { today: string; until: number; value: Backdrop } | null = null;

export async function getBackdrop(): Promise<Backdrop> {
  const { date: today } = toronto(new Date());
  if (cache && cache.today === today && cache.until > Date.now()) return cache.value;
  try {
    const value = await build(today);
    cache = { today, until: Date.now() + 60_000, value };
    return value;
  } catch (err) {
    // база или KV недоступны - хотя бы время года
    console.error('getBackdrop failed', err);
    return { theme: resolveTheme(today, mergeBackdrop(null), []), paws: false, density: 'mid' };
  }
}

/** Тема этой страницы: сегодняшняя или та, что смотрят через ?backdrop=halloween (&paws=1) */
export async function currentSeason(url: URL) {
  const now = await getBackdrop();
  const preview = url.searchParams.get('backdrop');
  if (!isTheme(preview)) return now;
  return { ...now, theme: preview, paws: url.searchParams.get('paws') === '1' };
}
