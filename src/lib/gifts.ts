// Вишлист подарков на сервере: список, кто что занял, бронь и отмена.
import { env } from 'cloudflare:workers';
import type { GiftRow, GiftState } from './gifts-core';

/** Кука браузера, из которого заходили в админку: ему не показываем, что уже занято */
export const OWNER_COOKIE = 'gifts_owner';
const CLAIMS_PER_DAY = 15;

const FIELDS = 'id, title, title_en, note, note_en, link, image, price, category, want, shared, status, done_by, position';

export const listGifts = async (all = false) =>
  (await env.DB.prepare(`SELECT ${FIELDS} FROM gifts ${all ? '' : `WHERE status != 'draft'`} ORDER BY position, created_at`).all<GiftRow>()).results;

export const getGift = (id: string) => env.DB.prepare(`SELECT ${FIELDS} FROM gifts WHERE id = ?`).bind(id).first<GiftRow>();

export async function giftStates(): Promise<Record<string, GiftState>> {
  const { results } = await env.DB.prepare(
    `SELECT gift_id, max(kind = 'full') AS taken, coalesce(sum(amount), 0) AS sum, count(*) AS n FROM gift_claims GROUP BY gift_id`,
  ).all<{ gift_id: string; taken: number; sum: number; n: number }>();
  return Object.fromEntries(results.map((r) => [r.gift_id, r.taken ? { t: 1 as const } : { s: r.sum, n: r.n }]));
}

export type ClaimRow = { id: string; gift_id: string; kind: 'full' | 'share'; name: string | null; amount: number | null; created_at: string };
export const listClaims = async () =>
  (await env.DB.prepare(`SELECT id, gift_id, kind, name, amount, created_at FROM gift_claims ORDER BY created_at`).all<ClaimRow>()).results;

async function sha(s: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, '0')).join('');
}

export type ClaimError = 'not_found' | 'taken' | 'bad_amount' | 'too_much' | 'limit';

/** Занять подарок или пообещать часть суммы. Все проверки в самом INSERT, чтобы двое не заняли одно и то же */
export async function claim(id: string, name: string | null, amount: number | null, ip: string): Promise<{ token: string } | { error: ClaimError }> {
  const g = await getGift(id);
  if (!g || g.status !== 'live') return { error: 'not_found' };
  const today = await env.DB.prepare(`SELECT count(*) AS n FROM gift_claims WHERE ip_hash = ? AND created_at > datetime('now', '-1 day')`).bind(ip).first<number>('n');
  if ((today ?? 0) >= CLAIMS_PER_DAY) return { error: 'limit' };

  const token = Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => b.toString(16).padStart(2, '0')).join('');
  const row = [crypto.randomUUID(), id, name, await sha(token), ip] as const;
  if (g.shared && g.price) {
    if (!amount) return { error: 'bad_amount' };
    const r = await env.DB.prepare(
      `INSERT INTO gift_claims (id, gift_id, kind, name, token_hash, ip_hash, amount)
       SELECT ?1, ?2, 'share', ?3, ?4, ?5, ?6
       WHERE NOT EXISTS (SELECT 1 FROM gift_claims WHERE gift_id = ?2 AND kind = 'full')
         AND (SELECT coalesce(sum(amount), 0) FROM gift_claims WHERE gift_id = ?2) + ?6 <= ?7`,
    ).bind(...row, amount, g.price).run();
    return r.meta.changes ? { token } : { error: 'too_much' };
  }
  const r = await env.DB.prepare(
    `INSERT INTO gift_claims (id, gift_id, kind, name, token_hash, ip_hash)
     SELECT ?1, ?2, 'full', ?3, ?4, ?5 WHERE NOT EXISTS (SELECT 1 FROM gift_claims WHERE gift_id = ?2)`,
  ).bind(...row).run();
  return r.meta.changes ? { token } : { error: 'taken' };
}

/** Передумал: возвращает id подарка или null, если такой брони уже нет */
export const cancelClaim = async (token: string) =>
  env.DB.prepare(`DELETE FROM gift_claims WHERE token_hash = ? RETURNING gift_id`).bind(await sha(token)).first<string>('gift_id');
