// Вишлист подарков: что занято, бронь и отмена.
//   GET  /api/gifts                                -> { ok, owner, states } (хозяину занятое не показываем)
//   POST /api/gifts { op: 'claim', id, name, amount } -> { ok, token }
//        { op: 'cancel', token }                      -> { ok, id }
import type { APIRoute } from 'astro';
import { json, error } from '../../lib/http';
import { ipHash } from '../../lib/upload';
import { giftStates, claim, cancelClaim, OWNER_COOKIE } from '../../lib/gifts';
import { MAX_CENTS } from '../../lib/gifts-core';

export const prerender = false;
const noStore = { headers: { 'cache-control': 'no-store' } };

export const GET: APIRoute = async ({ cookies }) => {
  const owner = cookies.has(OWNER_COOKIE);
  return json({ ok: true, owner, states: owner ? {} : await giftStates() }, noStore);
};

export const POST: APIRoute = async ({ request, cookies }) => {
  if (!request.headers.get('content-type')?.includes('application/json')) return error(415, 'json_only');
  let b: { op?: unknown; id?: unknown; name?: unknown; amount?: unknown; token?: unknown };
  try {
    b = ((await request.json()) ?? {}) as typeof b;
  } catch {
    return error(400, 'bad_json');
  }
  if (b.op === 'cancel') {
    const id = typeof b.token === 'string' && /^[a-f0-9]{40}$/.test(b.token) ? await cancelClaim(b.token) : null;
    return id ? json({ ok: true, id }, noStore) : error(404, 'not_found');
  }
  if (b.op !== 'claim' || typeof b.id !== 'string') return error(400, 'bad_op');
  // иначе по ответу «уже занято» хозяин узнал бы про сюрприз
  if (cookies.has(OWNER_COOKIE)) return error(403, 'owner');
  const name = typeof b.name === 'string' ? b.name.trim().slice(0, 60) || null : null;
  const amount = typeof b.amount === 'number' && Number.isSafeInteger(b.amount) && b.amount >= 100 && b.amount <= MAX_CENTS ? b.amount : null;
  const r = await claim(b.id, name, amount, await ipHash(request));
  if ('error' in r) return error(r.error === 'limit' ? 429 : r.error === 'not_found' ? 404 : r.error === 'bad_amount' ? 400 : 409, r.error);
  return json({ ok: true, token: r.token }, noStore);
};
