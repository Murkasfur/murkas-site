// Модерация фото и артов из админки. Логика та же, что у бота (bot/src/media.ts):
// файл переезжает между папками R2 pending/ -> media/ -> rejected/, статус в D1 меняется вместе с ним.
import { env } from 'cloudflare:workers';
import { REJECT_REASONS } from '../media-core';

export type MediaRow = {
  id: string; kind: 'photo' | 'art'; status: string;
  title_ru: string | null; title_en: string | null; caption_ru: string | null; caption_en: string | null;
  character: string | null; category: string | null; event_id: string | null; look_id: string | null;
  person_name: string | null; person_url: string | null; created_date: string | null; taken_date: string | null; original_url: string | null;
  pinned: number; bytes: number; mime: string; r2_key: string | null; blur_requested: number; reject_reason: string | null;
  batch_id: string | null; position: number | null; width: number | null; height: number | null;
  uploaded_at: string; published_at: string | null; rejected_at: string | null;
};

export const CHAR_RU: Record<string, string> = { arbyss: 'Arbyss', murkas: 'Муркас', both: 'Оба' };
export const CAT_RU: Record<string, string> = { group: 'Общее фото', full: 'Фулл', partial: 'Партиал', walks: 'Прогулки', backstage: 'Бэкстейдж', parties: 'Вечеринки', kigurumi: 'Кигуруми' };
export const ART_RU: Record<string, string> = { full: 'Полноцвет', sketch: 'Скетч', ref: 'Рефшит', stickers: 'Стикеры', comic: 'Комикс', ych: 'YCH' };
export const REASON_RU: Record<string, string> = { off_topic: 'Не по теме', quality: 'Плохое качество', duplicate: 'Дубль', not_theirs: 'Чужое / без разрешения', other: 'Другое' };
export const catList = (v: string | null) => (v ?? '').split(',').map((x) => x.trim()).filter(Boolean);
export const catName = (r: { kind: string; category: string | null }) =>
  catList(r.category).map((c) => (r.kind === 'art' ? ART_RU : CAT_RU)[c] ?? c).join(' + ');

/** Превью для админки: любой статус, через /api/admin/file */
export const adminFileUrl = (id: string) => `/api/admin/file/${id}`;

const getRow = (id: string) => env.DB.prepare(`SELECT * FROM media WHERE id = ?`).bind(id).first<MediaRow>();

async function move(row: MediaRow, folder: 'pending' | 'media' | 'rejected') {
  if (!row.r2_key) return null;
  const to = `${folder}/${row.r2_key.split('/').pop()}`;
  if (to === row.r2_key) return to;
  const obj = await env.MEDIA.get(row.r2_key);
  if (!obj) return null;
  await env.MEDIA.put(to, obj.body, { httpMetadata: obj.httpMetadata });
  await env.MEDIA.delete(row.r2_key);
  return to;
}

async function publish(row: MediaRow) {
  const key = await move(row, 'media');
  await env.DB.prepare(`UPDATE media SET status = 'published', r2_key = coalesce(?, r2_key), published_at = datetime('now'), reject_reason = NULL WHERE id = ?`).bind(key, row.id).run();
}
async function reject(row: MediaRow, reason: string) {
  const key = await move(row, 'rejected');
  await env.DB.prepare(`UPDATE media SET status = 'rejected', r2_key = coalesce(?, r2_key), reject_reason = ?, rejected_at = datetime('now'), published_at = NULL WHERE id = ?`).bind(key, reason, row.id).run();
}
async function toPending(row: MediaRow) {
  const key = await move(row, 'pending');
  await env.DB.prepare(`UPDATE media SET status = 'pending', r2_key = coalesce(?, r2_key), reject_reason = NULL, published_at = NULL WHERE id = ?`).bind(key, row.id).run();
}
async function destroy(row: MediaRow) {
  if (row.r2_key) await env.MEDIA.delete(row.r2_key);
  await env.DB.prepare(`UPDATE media SET status = 'deleted', r2_key = NULL, deleted_at = datetime('now') WHERE id = ?`).bind(row.id).run();
}

/** Пачка закрыта, когда в ней не осталось ждущих файлов */
async function closeBatches(ids: (string | null)[]) {
  for (const b of new Set(ids.filter((x): x is string => !!x))) {
    const left = await env.DB.prepare(`SELECT count(*) AS n FROM media WHERE batch_id = ? AND status = 'pending'`).bind(b).first<number>('n');
    await env.DB.prepare(`UPDATE upload_batches SET status = ? WHERE id = ? AND status != 'uploading'`).bind(left ? 'pending' : 'done', b).run();
  }
}

export type MediaAction = 'publish' | 'reject' | 'pending' | 'delete' | 'pin' | 'unpin' | 'blur' | 'unblur';

/** Применить действие к списку файлов. Возвращает, сколько получилось */
export async function applyMedia(ids: string[], action: MediaAction, reason = 'other'): Promise<number> {
  if (action === 'reject' && !(REJECT_REASONS as readonly string[]).includes(reason)) reason = 'other';
  let n = 0;
  const batches: (string | null)[] = [];
  for (const id of ids.slice(0, 100)) {
    const row = await getRow(id);
    if (!row || row.status === 'deleted' || row.status === 'uploading') continue;
    batches.push(row.batch_id);
    switch (action) {
      case 'publish': await publish(row); break;
      case 'reject': await reject(row, reason); break;
      case 'pending': await toPending(row); break;
      case 'delete': await destroy(row); break;
      case 'pin': case 'unpin':
        await env.DB.prepare(`UPDATE media SET pinned = ? WHERE id = ?`).bind(action === 'pin' ? 1 : 0, id).run(); break;
      case 'blur': case 'unblur':
        await env.DB.prepare(`UPDATE media SET blur_requested = ? WHERE id = ?`).bind(action === 'blur' ? 1 : 0, id).run(); break;
    }
    n++;
  }
  await closeBatches(batches);
  return n;
}

/** Поля, которые можно поправить у файла */
export async function updateMeta(id: string, m: {
  character: string | null; category: string | null; event_id: string | null; look_id: string | null;
  caption_ru: string | null; caption_en: string | null; title_ru: string | null; title_en: string | null;
  person_name: string | null; person_url: string | null; taken_date: string | null; created_date: string | null; original_url: string | null;
}) {
  await env.DB.prepare(
    `UPDATE media SET character = ?, category = ?, event_id = ?, look_id = ?, caption_ru = ?, caption_en = ?, title_ru = ?, title_en = ?,
       person_name = ?, person_url = ?, taken_date = ?, created_date = ?, original_url = ? WHERE id = ?`,
  ).bind(m.character, m.category, m.event_id, m.look_id, m.caption_ru, m.caption_en, m.title_ru, m.title_en,
    m.person_name, m.person_url, m.taken_date, m.created_date, m.original_url, id).run();
}

export async function listMedia(status: string, kind: string | null, page: number, eventId: string | null = null, perPage = 48) {
  const where = [`status = ?`];
  const args: unknown[] = [status];
  if (kind === 'photo' || kind === 'art') {
    where.push(`kind = ?`);
    args.push(kind);
  }
  if (eventId) {
    where.push(`event_id = ?`);
    args.push(eventId);
  }
  const order = status === 'published' ? `pinned DESC, coalesce(published_at, uploaded_at) DESC` : status === 'rejected' ? `rejected_at DESC` : `uploaded_at DESC, position`;
  const [rows, total] = await env.DB.batch([
    env.DB.prepare(`SELECT * FROM media WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ? OFFSET ?`).bind(...args, perPage, page * perPage),
    env.DB.prepare(`SELECT count(*) AS n FROM media WHERE ${where.join(' AND ')}`).bind(...args),
  ]);
  return { rows: rows.results as MediaRow[], total: (total.results[0] as { n: number }).n };
}

export type PendingBatch = { id: string; kind: 'photo' | 'art'; meta: Record<string, unknown>; created_at: string; rows: MediaRow[] };

/** Ждущие модерации, сгруппированные по заявкам (файлы без пачки - отдельной группой) */
export async function pendingGroups(): Promise<PendingBatch[]> {
  const [rows, batches] = await env.DB.batch([
    env.DB.prepare(`SELECT * FROM media WHERE status = 'pending' ORDER BY uploaded_at, position LIMIT 300`),
    env.DB.prepare(`SELECT id, kind, meta, created_at FROM upload_batches WHERE id IN (SELECT DISTINCT batch_id FROM media WHERE status = 'pending')`),
  ]);
  const byId = new Map<string, PendingBatch>();
  for (const b of batches.results as { id: string; kind: 'photo' | 'art'; meta: string; created_at: string }[]) {
    let meta: Record<string, unknown> = {};
    try { meta = JSON.parse(b.meta); } catch { /* пусто */ }
    byId.set(b.id, { id: b.id, kind: b.kind, meta, created_at: b.created_at, rows: [] });
  }
  const loose: PendingBatch = { id: '', kind: 'photo', meta: {}, created_at: '', rows: [] };
  for (const r of rows.results as MediaRow[]) (r.batch_id && byId.get(r.batch_id) ? byId.get(r.batch_id)! : loose).rows.push(r);
  const out = [...byId.values()].filter((b) => b.rows.length);
  if (loose.rows.length) out.push(loose);
  return out;
}
