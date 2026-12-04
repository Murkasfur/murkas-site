// Страница «Хочу в будущем» (/wishlist): чемоданы лежат одним JSON-массивом в KV SETTINGS (ключ `wishlist`).
// Пока в KV пусто, берётся стартовый список из src/data/wishlist.json.
// Правка на странице тем же ключом, что у ИКЕА (IKEA_TOKEN).
import { env } from 'cloudflare:workers';
import seed from '../data/wishlist.json';
import { cleanItems, type WishItem } from './wishlist-view';

export const WISH_KEY = 'wishlist';

/** fresh = читать без кэша (для записи), иначе Worker держит значение до 30 с */
export async function getWishes(fresh = false): Promise<WishItem[]> {
  try {
    const raw = await env.SETTINGS.get(WISH_KEY, fresh ? { type: 'json' } : { type: 'json', cacheTtl: 30 });
    return cleanItems(raw ?? seed);
  } catch (err) {
    console.error('getWishes failed', err);
    return cleanItems(seed);
  }
}

export async function saveWishes(items: WishItem[]) {
  await env.SETTINGS.put(WISH_KEY, JSON.stringify(items));
}
