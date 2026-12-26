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
    `SELECT gift_id, max(kind = 'full') AS taken, coalesce(sum(amount), 0) AS sum, count(*) AS n, count(contact) AS org FROM gift_claims GROUP BY gift_id`,
  ).all<{ gift_id: string; taken: number; sum: number; n: number; org: number }>();
  return Object.fromEntries(results.map((r) => [r.gift_id, r.taken ? { t: 1 as const } : { s: r.sum, n: r.n, ...(r.org ? { o: 1 as const } : {}) }]));
}

export type ClaimRow = { id: string; gift_id: string; kind: 'full' | 'share'; name: string | null; amount: number | null; contact: string | null; created_at: string };
export const listClaims = async () =>
  (await env.DB.prepare(`SELECT id, gift_id, kind, name, amount, contact, created_at FROM gift_claims ORDER BY created_at`).all<ClaimRow>()).results;

async function sha(s: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, '0')).join('');
}

export type ClaimError = 'not_found' | 'taken' | 'bad_amount' | 'too_much' | 'limit';

/** Занять подарок или пообещать часть суммы. Все проверки в самом INSERT, чтобы двое не заняли одно и то же */
export async function claim(id: string, name: string | null, amount: number | null, ip: string, contact: string | null = null): Promise<{ token: string } | { error: ClaimError }> {
  const g = await getGift(id);
  if (!g || g.status !== 'live') return { error: 'not_found' };
  const today = await env.DB.prepare(`SELECT count(*) AS n FROM gift_claims WHERE ip_hash = ? AND created_at > datetime('now', '-1 day')`).bind(ip).first<number>('n');
  if ((today ?? 0) >= CLAIMS_PER_DAY) return { error: 'limit' };

  const token = Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => b.toString(16).padStart(2, '0')).join('');
  const row = [crypto.randomUUID(), id, name, await sha(token), ip] as const;
  if (g.shared && g.price) {
    if (!amount) return { error: 'bad_amount' };
    const r = await env.DB.prepare(
      `INSERT INTO gift_claims (id, gift_id, kind, name, token_hash, ip_hash, amount, contact)
       SELECT ?1, ?2, 'share', ?3, ?4, ?5, ?6,
         CASE WHEN EXISTS (SELECT 1 FROM gift_claims WHERE gift_id = ?2 AND contact IS NOT NULL) THEN NULL ELSE ?8 END
       WHERE NOT EXISTS (SELECT 1 FROM gift_claims WHERE gift_id = ?2 AND kind = 'full')
         AND (SELECT coalesce(sum(amount), 0) FROM gift_claims WHERE gift_id = ?2) + ?6 <= ?7`,
    ).bind(...row, amount, g.price, contact).run();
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

/** Кто уже скинулся, берётся купить. Организатор у подарка один */
export async function volunteer(token: string, contact: string): Promise<{ id: string } | { error: 'not_found' | 'has_organizer' }> {
  const hash = await sha(token);
  const id = await env.DB.prepare(
    `UPDATE gift_claims SET contact = ?1 WHERE token_hash = ?2 AND kind = 'share'
       AND NOT EXISTS (SELECT 1 FROM gift_claims o WHERE o.gift_id = gift_claims.gift_id AND o.contact IS NOT NULL)
     RETURNING gift_id`,
  ).bind(contact, hash).first<string>('gift_id');
  if (id) return { id };
  const mine = await env.DB.prepare(`SELECT 1 FROM gift_claims WHERE token_hash = ? AND kind = 'share'`).bind(hash).first();
  return { error: mine ? 'has_organizer' : 'not_found' };
}

/** Контакты организаторов тех складчин, где у спрашивающего есть свой взнос */
export async function organizers(tokens: string[]): Promise<Record<string, { contact: string; me: boolean }>> {
  if (!tokens.length) return {};
  const hashes = await Promise.all(tokens.map(sha));
  const marks = hashes.map(() => '?').join(', ');
  const { results } = await env.DB.prepare(
    `SELECT gift_id, contact, token_hash FROM gift_claims WHERE contact IS NOT NULL
       AND gift_id IN (SELECT gift_id FROM gift_claims WHERE token_hash IN (${marks}))`,
  ).bind(...hashes).all<{ gift_id: string; contact: string; token_hash: string }>();
  return Object.fromEntries(results.map((r) => [r.gift_id, { contact: r.contact, me: hashes.includes(r.token_hash) }]));
}
