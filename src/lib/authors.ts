// Авторы постов (друзья и пародии). Пост без автора - от Murkas.
import { env } from 'cloudflare:workers';
import type { Lang } from './posts-core';

export type AuthorRow = {
  id: string; name: string; name_en: string | null; bio_ru: string | null; bio_en: string | null;
  avatar: string | null; links: string | null; parody: number; page: number; aliases: string | null; created_at: string;
};
export type Author = {
  id: string; name: string; initial: string; bio: string | null; avatar: string | null; parody: boolean; page: boolean;
  links: { label: string; url: string }[]; posts?: number; since?: string;
};

const parseJson = <T>(s: string | null, d: T): T => { try { return s ? (JSON.parse(s) as T) : d; } catch { return d; } };

export function toAuthor(r: AuthorRow, lang: Lang): Author {
  const name = (lang === 'en' && r.name_en) || r.name;
  return {
    id: r.id,
    name,
    initial: [...name.replace(/^[^\p{L}\p{N}]+/u, '')][0]?.toUpperCase() ?? '?',
    bio: (lang === 'en' ? r.bio_en || r.bio_ru : r.bio_ru || r.bio_en) || null,
    avatar: r.avatar ? r.avatar.split('/').pop()! : null,
    parody: !!r.parody,
    page: !!r.page,
    links: parseJson<{ label: string; url: string }[]>(r.links, []).filter((l) => /^https?:\/\//.test(l.url)),
  };
}

export async function authorsByIds(ids: string[], lang: Lang) {
  const u = [...new Set(ids.filter(Boolean))];
  if (!u.length) return new Map<string, Author>();
  const { results } = await env.DB.prepare(`SELECT * FROM authors WHERE id IN (${u.map(() => '?').join(',')})`).bind(...u).all<AuthorRow>();
  return new Map(results.map((r) => [r.id, toAuthor(r, lang)]));
}

/** Авторы со страницами и числом опубликованных постов (для «Кто ещё пишет») */
export async function listAuthors(lang: Lang, all = false, keep = '') {
  const { results } = await env.DB.prepare(
    `SELECT a.*, (SELECT count(*) FROM posts p WHERE p.author_id = a.id AND p.status = 'published') AS n,
            (SELECT min(published_at) FROM posts p WHERE p.author_id = a.id AND p.status = 'published') AS since
     FROM authors a ${all ? '' : 'WHERE a.page = 1'} ORDER BY n DESC, a.name`,
  ).all<AuthorRow & { n: number; since: string | null }>();
  return results.filter((r) => all || r.n > 0 || r.id === keep).map((r) => ({ ...toAuthor(r, lang), posts: r.n, since: r.since ?? undefined }));
}

export async function getAuthor(id: string, lang: Lang) {
  const r = await env.DB.prepare(`SELECT * FROM authors WHERE id = ?`).bind(id).first<AuthorRow>();
  return r ? toAuthor(r, lang) : null;
}

export const murkasPosts = async () =>
  (await env.DB.prepare(`SELECT count(*) AS n FROM posts WHERE status = 'published' AND author_id IS NULL`).first<number>('n')) ?? 0;

// ---------- для импорта и админки ----------

const TR: Record<string, string> = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
export const slugify = (s: string) =>
  [...s.toLowerCase()].map((c) => TR[c] ?? c).join('').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'author';

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const SELF = 'import:self';
export const selfNames = async () => ((await env.SETTINGS.get(SELF, { type: 'json' })) as string[] | null) ?? [];
export async function addSelf(name: string) {
  const s = await selfNames();
  if (!s.includes(norm(name))) s.push(norm(name));
  await env.SETTINGS.put(SELF, JSON.stringify(s.slice(-200)));
}

/** Найти автора по имени из выгрузки или завести нового. null - это сам Murkas */
export async function resolveAuthor(raw: string): Promise<string | null> {
  const name = raw.trim().slice(0, 80);
  if (!name) return null;
  const n = norm(name);
  if ((await selfNames()).includes(n) || n === 'murkas' || n === 'муркас') return null;
  const { results } = await env.DB.prepare(`SELECT id, name, name_en, aliases FROM authors`).all<AuthorRow>();
  const hit = results.find((a) => norm(a.name) === n || norm(a.name_en ?? '') === n || parseJson<string[]>(a.aliases, []).some((x) => norm(x) === n));
  if (hit) return hit.id;
  let id = slugify(name);
  for (let k = 2; results.some((a) => a.id === id); k++) id = `${slugify(name)}-${k}`;
  await env.DB.prepare(`INSERT INTO authors (id, name, aliases) VALUES (?, ?, ?)`).bind(id, name, JSON.stringify([name])).run();
  return id;
}
