// Посты для публичной части сайта: лента, один пост, счётчик просмотров.
import { env } from 'cloudflare:workers';
import { platform, textIn, parseTags, type Lang, type PlatformKey } from './posts-core';
import { authorsByIds, type Author } from './authors';

export type PublicPost = {
  id: string; lang: Lang; text: string; auto: boolean; tags: string[]; sensitive: boolean; pinned: boolean;
  source: 'studio' | 'telegram' | 'tiktok'; sourceUrl: string | null; date: string; views: number;
  media: { kind: 'image' | 'video'; file: string }[];
  links: { platform: PlatformKey; name: string; url: string }[];
  /** null - Murkas */
  author: Author | null;
  fwd: { name: string; bot: boolean } | null;
};

type Row = {
  id: string; lang: Lang; text_ru: string | null; text_en: string | null; translation: string; tags: string | null;
  sensitive: number; pinned: number; source: PublicPost['source']; source_url: string | null; published_at: string; views: number; tg_views: number | null;
  author_id: string | null; fwd_from: string | null; fwd_id: string | null;
};

async function hydrate(rows: Row[], lang: Lang): Promise<PublicPost[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const qs = ids.map(() => '?').join(',');
  const [m, t] = await env.DB.batch([
    env.DB.prepare(`SELECT post_id, kind, r2_key FROM post_media WHERE post_id IN (${qs}) ORDER BY position`).bind(...ids),
    env.DB.prepare(`SELECT post_id, platform, url FROM post_targets WHERE post_id IN (${qs}) AND status = 'done' AND url IS NOT NULL`).bind(...ids),
  ]);
  const media = m.results as { post_id: string; kind: 'image' | 'video'; r2_key: string }[];
  const links = t.results as { post_id: string; platform: PlatformKey; url: string }[];
  const authors = await authorsByIds(rows.map((r) => r.author_id ?? ''), lang);
  const srcIds = [...new Set(rows.map((r) => r.fwd_id).filter(Boolean))] as string[];
  const bots = new Set(
    srcIds.length ? (await env.DB.prepare(`SELECT id FROM sources WHERE bot = 1 AND id IN (${srcIds.map(() => '?').join(',')})`).bind(...srcIds).all<{ id: string }>()).results.map((x) => x.id) : [],
  );
  return rows.map((r) => {
    const own = r.lang === lang;
    const has = lang === 'ru' ? !!r.text_ru : !!r.text_en;
    return {
      id: r.id,
      lang: has ? lang : r.lang,
      text: textIn(r, lang),
      // перевод показан и не проверен руками
      auto: !own && has && r.translation === 'auto',
      tags: parseTags(r.tags),
      sensitive: !!r.sensitive,
      pinned: !!r.pinned,
      source: r.source,
      sourceUrl: r.source_url,
      date: r.published_at ?? (r as Row & { created_at: string }).created_at,
      views: r.views + (r.tg_views ?? 0),
      media: media.filter((x) => x.post_id === r.id).map((x) => ({ kind: x.kind, file: x.r2_key.split('/').pop()! })),
      links: links.filter((x) => x.post_id === r.id).map((x) => ({ platform: x.platform, name: platform(x.platform)?.name ?? x.platform, url: x.url })),
      author: (r.author_id && authors.get(r.author_id)) || null,
      fwd: r.fwd_from ? { name: r.fwd_from, bot: !!r.fwd_id && bots.has(r.fwd_id) } : null,
    };
  });
}

export const PER_PAGE = 15;

export type FeedFilter = 'video' | 'photo' | 'text' | 'reposts' | '';

/** Лента: фильтр по виду поста и поиск по тексту и тегам */
export async function listPosts(lang: Lang, page = 0, f: FeedFilter = '', q = '', author = '') {
  const where = [`status = 'published'`];
  const args: unknown[] = [];
  if (author) { where.push(`author_id = ?${args.length + 1}`); args.push(author); }
  if (f === 'video') where.push(`(EXISTS (SELECT 1 FROM post_media m WHERE m.post_id = posts.id AND m.kind = 'video') OR EXISTS (SELECT 1 FROM post_targets t WHERE t.post_id = posts.id AND t.platform = 'tiktok' AND t.status = 'done') OR source = 'tiktok')`);
  if (f === 'photo') where.push(`EXISTS (SELECT 1 FROM post_media m WHERE m.post_id = posts.id AND m.kind = 'image')`);
  if (f === 'reposts') where.push(`fwd_from IS NOT NULL`);
  if (f === 'text') where.push(`NOT EXISTS (SELECT 1 FROM post_media m WHERE m.post_id = posts.id) AND source != 'tiktok'`);
  const needle = q.trim().replace(/^#/, '').toLowerCase().slice(0, 60);
  if (needle) {
    const k = args.length + 1;
    where.push(`(lower(coalesce(text_ru, '')) LIKE ?${k} OR lower(coalesce(text_en, '')) LIKE ?${k} OR lower(coalesce(tags, '')) LIKE ?${k} OR coalesce(text_ru, '') LIKE ?${k + 1} OR coalesce(text_en, '') LIKE ?${k + 1})`);
    const clean = needle.replace(/[%_]/g, '');
    args.push(`%${clean}%`, `%${clean.charAt(0).toUpperCase()}${clean.slice(1)}%`);
  }
  const { results } = await env.DB.prepare(
    `SELECT * FROM posts WHERE ${where.join(' AND ')} ORDER BY published_at DESC, id DESC LIMIT ${PER_PAGE + 1} OFFSET ${page * PER_PAGE}`,
  ).bind(...args).all<Row>();
  const more = results.length > PER_PAGE;
  return { posts: await hydrate(results.slice(0, PER_PAGE), lang), more };
}

export async function getPublicPost(id: string, lang: Lang) {
  const r = await env.DB.prepare(`SELECT * FROM posts WHERE id = ? AND status = 'published'`).bind(id).first<Row>();
  return r ? (await hydrate([r], lang))[0] : null;
}

const BOT = /bot|crawl|spider|preview|facebookexternalhit|embed|slurp|curl|wget|python|headless/i;
export const isBot = (ua: string | null) => !ua || BOT.test(ua);

/** +1 просмотр каждому посту из списка (за день и всего) */
export async function countViews(ids: string[]) {
  const day = new Date().toISOString().slice(0, 10);
  const ok = ids.filter((x) => /^[a-z0-9]{6,20}$/.test(x)).slice(0, 30);
  if (!ok.length) return;
  await env.DB.batch(ok.flatMap((id) => [
    env.DB.prepare(`UPDATE posts SET views = views + 1 WHERE id = ? AND status = 'published'`).bind(id),
    env.DB.prepare(`INSERT INTO post_views (post_id, day, n) SELECT ?1, ?2, 1 WHERE EXISTS (SELECT 1 FROM posts WHERE id = ?1 AND status = 'published')
                    ON CONFLICT (post_id, day) DO UPDATE SET n = n + 1`).bind(id, day),
  ]));
}
