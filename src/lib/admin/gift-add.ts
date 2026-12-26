// Добавить вещи в вишлист из свободного текста: по одной на строку, ссылка или пара слов.
// Общее для админки и Telegram-бота, поэтому без astro и без студии.
import { fetchMeta } from './gift-meta';
import { cleanLink } from '../gifts-core';
import { shortId } from '../media-core';

export const MAX_LINES = 20;
export type NewGift = { id: string; title: string; link: string | null; image: string | null; price: number | null };

export const giftLines = (text: string) => [...new Set(text.split('\n').map((l) => l.trim()).filter(Boolean))];

/** image - своё фото (прислали боту), оно важнее картинки из магазина */
export async function addGifts(db: D1Database, lines: string[], status: 'draft' | 'live', image: string | null = null): Promise<NewGift[]> {
  const items = await Promise.all(lines.map(async (l): Promise<NewGift> => {
    const id = shortId(8);
    const url = /https?:\/\/\S+/.exec(l)?.[0];
    const link = cleanLink(url);
    if (!link) return { id, title: l.slice(0, 120), link: null, image, price: null };
    const m = await fetchMeta(link, !image);
    const own = l.replace(url!, '').trim(); // «плед https://…»: своё название важнее
    return { id, title: (own || m.title).slice(0, 120), link, image: image ?? m.image, price: m.price };
  }));
  const pos = ((await db.prepare(`SELECT max(position) AS m FROM gifts`).first<number>('m')) ?? 0) + 1;
  await db.batch(items.map((g, i) =>
    db.prepare(`INSERT INTO gifts (id, title, link, image, price, status, position) VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(g.id, g.title, g.link, g.image, g.price, status, pos + i)));
  return items;
}
