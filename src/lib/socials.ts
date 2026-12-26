// Соцсети сайта: один JSON-массив в KV SETTINGS (ключ `socials`), правятся в /admin/socials.
// Пока в KV пусто, берётся стартовый список из src/data/site.ts.
import { env } from 'cloudflare:workers';
import { socials as seed } from '../data/site';
import { cleanSocials, type Social } from './socials-core';

export const SOCIALS_KEY = 'socials';

/** Все записи, вместе со скрытыми (для админки). fresh = читать без кэша */
export async function getAllSocials(fresh = false): Promise<Social[]> {
  const raw = await env.SETTINGS.get(SOCIALS_KEY, fresh ? { type: 'json' } : { type: 'json', cacheTtl: 60 });
  return cleanSocials(raw ?? seed);
}

/** Видимые на сайте */
export async function getSocials(): Promise<Social[]> {
  const all = await getAllSocials().catch((err) => {
    console.error('getSocials failed', err);
    return cleanSocials(seed);
  });
  return all.filter((x) => x.place !== 'off');
}

export const saveSocials = (items: Social[]) => env.SETTINGS.put(SOCIALS_KEY, JSON.stringify(items));
