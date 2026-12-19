// Импорт старых постов из выгрузок Telegram (Telegram Desktop → Экспорт канала, JSON) и TikTok («Скачать данные», JSON).
// Разбор файлов идёт в браузере (страница /admin/posts/import), сюда приходят готовые посты по одному.
// Импортированные посты ложатся скрытыми: на сайте их включаешь сам.
import { env } from 'cloudflare:workers';
import { shortId } from '../media-core';
import { PLATFORMS, parseTags } from '../posts-core';
import { resolveAuthor, selfNames, upsertSource } from '../authors';

export type ImportItem = {
  source: 'telegram' | 'tiktok'; url: string; date: number; text: string;
  /** подпись автора и ID его аккаунта (from_id) */
  author?: string; fromId?: string;
  /** откуда переслано: имя и ID; channel - ID самого канала, чтобы не считать репостом пересылку своего */
  fwd?: string; fwdId?: string; channel?: string;
  /** для вебхука: сразу на сайт и id альбома */
  status?: 'hidden' | 'published'; tgGroup?: string;
};

const KEY = 'import:info';
export type ImportInfo = Partial<Record<'telegram' | 'tiktok', { at: string; file: string; posts: number; photos: number; videos: number }>>;
export const getInfo = async () => ((await env.SETTINGS.get(KEY, { type: 'json' })) as ImportInfo | null) ?? {};
export async function setInfo(source: 'telegram' | 'tiktok', v: NonNullable<ImportInfo['telegram']>) {
  const i = await getInfo();
  i[source] = v;
  await env.SETTINGS.put(KEY, JSON.stringify(i));
}

/** Хэштеги из текста уходят в теги, в тексте остаётся только сам пост */
export function splitTags(text: string) {
  const tags = [...text.matchAll(/(^|\s)#([\p{L}\p{N}_]{2,40})/gu)].map((m) => m[2]);
  const clean = text.replace(/(^|\s)#[\p{L}\p{N}_]{2,40}/gu, '$1').replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return { text: clean, tags: parseTags(tags.join(',')).join(', ') || null };
}

const sqlDate = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

/** Создать скрытый пост из выгрузки. Повторный импорт того же оригинала ничего не дублирует */
export async function importOne(it: ImportItem): Promise<{ id: string; existed: boolean }> {
  const self = await selfNames();
  // репост: переслано не от себя и не из своего же канала
  const fwdName = it.fwd?.trim().slice(0, 80) || null;
  const fwdId = it.fwdId && /^(user|channel|chat)\d+$/.test(it.fwdId) ? it.fwdId : null;
  const own = !!fwdId && (self.includes(fwdId) || fwdId === `channel${it.channel}`);
  const fwd = fwdName && !own ? fwdName : null;
  const srcId = fwd ? fwdId ?? `name:${fwd.toLowerCase()}` : null;
  if (fwd && srcId) await upsertSource(srcId, fwd);
  // автор - тот, кто выложил пост в канал (подпись + ID аккаунта); у репоста это тоже он
  const authorId = await resolveAuthor(it.author ?? '', it.fromId, self);
  const was = await env.DB.prepare(`SELECT id FROM posts WHERE source_url = ?`).bind(it.url).first<string>('id');
  if (was) {
    // повторная загрузка обновляет автора и репост; автора, поставленного руками, не трогает
    await env.DB.prepare(`UPDATE posts SET author_id = CASE WHEN author_manual = 1 THEN author_id ELSE ? END, fwd_from = ?, fwd_id = ? WHERE id = ?`).bind(authorId, fwd, srcId, was).run();
    return { id: was, existed: true };
  }
  const { text, tags } = splitTags(it.text);
  const lang = /[а-яё]/i.test(text) ? 'ru' : 'en';
  const id = shortId(8);
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO posts (id, status, source, source_url, lang, text_ru, text_en, tags, translation, published_at, created_at, author_id, fwd_from, fwd_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'auto', ?, ?, ?, ?, ?)`,
    ).bind(id, it.status ?? 'hidden', it.source, it.url, lang, lang === 'ru' ? text || null : null, lang === 'en' ? text || null : null, tags, sqlDate(it.date), sqlDate(it.date), authorId, fwd, srcId),
    ...PLATFORMS.map((pl) =>
      env.DB.prepare(`INSERT INTO post_targets (post_id, platform, enabled, lang, status, url) VALUES (?, ?, ?, ?, ?, ?)`).bind(
        id, pl.key, pl.key === it.source ? 1 : 0, lang, pl.key === it.source ? 'done' : 'idle', pl.key === it.source ? it.url : null,
      ),
    ),
  ]);
  return { id, existed: false };
}

const NOT = 'import:distinct';
/** Похожие пары «пост Telegram + видео TikTok»: ссылка на видео в тексте или один и тот же день */
export async function findPairs() {
  const { results } = await env.DB.prepare(
    `SELECT id, source, source_url, coalesce(text_ru, text_en, '') AS text, published_at FROM posts WHERE source IN ('telegram', 'tiktok') ORDER BY published_at`,
  ).all<{ id: string; source: string; source_url: string; text: string; published_at: string }>();
  const no = new Set(((await env.SETTINGS.get(NOT, { type: 'json' })) as string[] | null) ?? []);
  const tg = results.filter((r) => r.source === 'telegram');
  const tt = results.filter((r) => r.source === 'tiktok');
  const pairs: { tg: (typeof results)[number]; tt: (typeof results)[number]; why: 'link' | 'day' }[] = [];
  const used = new Set<string>();
  for (const v of tt) {
    const vid = v.source_url.match(/video\/(\d+)/)?.[1];
    let m = vid ? tg.find((t) => !used.has(t.id) && t.text.includes(vid)) : undefined;
    let why: 'link' | 'day' = 'link';
    if (!m) {
      m = tg.find((t) => !used.has(t.id) && Math.abs(Date.parse(`${t.published_at}Z`) - Date.parse(`${v.published_at}Z`)) < 36 * 3600e3);
      why = 'day';
    }
    if (m && !no.has(`${m.id}|${v.id}`)) {
      used.add(m.id);
      pairs.push({ tg: m, tt: v, why });
    }
  }
  return pairs;
}
export async function markDistinct(a: string, b: string) {
  const no = ((await env.SETTINGS.get(NOT, { type: 'json' })) as string[] | null) ?? [];
  no.push(`${a}|${b}`);
  await env.SETTINGS.put(NOT, JSON.stringify(no.slice(-2000)));
}

/** Склеить: пост Telegram остаётся (у него медиа), TikTok становится его копией «Также в TikTok» */
export async function mergePair(tgId: string, ttId: string) {
  const tt = await env.DB.prepare(`SELECT source_url, tags, status FROM posts WHERE id = ? AND source = 'tiktok'`).bind(ttId).first<{ source_url: string; tags: string | null; status: string }>();
  const tg = await env.DB.prepare(`SELECT tags FROM posts WHERE id = ? AND source = 'telegram'`).bind(tgId).first<{ tags: string | null }>();
  if (!tt || !tg) throw new Error('Пара не нашлась');
  await env.DB.batch([
    env.DB.prepare(`UPDATE post_targets SET enabled = 1, status = 'done', url = ? WHERE post_id = ? AND platform = 'tiktok'`).bind(tt.source_url, tgId),
    env.DB.prepare(`UPDATE posts SET tags = ?, status = CASE WHEN ? = 'published' THEN 'published' ELSE status END WHERE id = ?`)
      .bind(parseTags(`${tg.tags ?? ''},${tt.tags ?? ''}`).join(', ') || null, tt.status, tgId),
    env.DB.prepare(`DELETE FROM post_targets WHERE post_id = ?`).bind(ttId),
    env.DB.prepare(`DELETE FROM post_views WHERE post_id = ?`).bind(ttId),
    env.DB.prepare(`DELETE FROM posts WHERE id = ?`).bind(ttId),
  ]);
}

/** После импорта: убрать авторов, которых завёл импорт и у которых не осталось постов */
export async function cleanupAuthors() {
  await env.DB.prepare(`DELETE FROM authors WHERE auto = 1 AND NOT EXISTS (SELECT 1 FROM posts p WHERE p.author_id = authors.id)`).run();
}
