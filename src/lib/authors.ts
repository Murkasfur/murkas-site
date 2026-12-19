// Авторы постов (друзья и пародии). Пост без автора - от Murkas.
import { env } from 'cloudflare:workers';
import type { Lang } from './posts-core';

export type AuthorRow = {
  id: string; name: string; name_en: string | null; bio_ru: string | null; bio_en: string | null;
  avatar: string | null; links: string | null; parody: number; page: number; aliases: string | null; created_at: string;
  tg_id: string | null; auto: number;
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
/** Имена и ID аккаунтов, которые на самом деле Рома (кнопка «Это я») */
export const selfNames = async () => ((await env.SETTINGS.get(SELF, { type: 'json' })) as string[] | null) ?? [];
export async function addSelf(...names: (string | null | undefined)[]) {
  const s = await selfNames();
  for (const n of names) if (n && !s.includes(norm(n))) s.push(norm(n));
  await env.SETTINGS.put(SELF, JSON.stringify(s.slice(-300)));
}

/**
 * Автор поста из выгрузки: по ID аккаунта (from_id), а если его нет - по подписи.
 * null - это сам Murkas. Новый автор заводится с подписью как именем, потом его можно переименовать.
 */
export async function resolveAuthor(raw: string, tgId?: string | null, self?: string[]): Promise<string | null> {
  const name = raw.trim().slice(0, 80);
  const id = tgId && /^user\d+$/.test(tgId) ? tgId : null;
  if (!name && !id) return null;
  const me = self ?? (await selfNames());
  if ((id && me.includes(id)) || (!id && (me.includes(norm(name)) || ['murkas', 'муркас'].includes(norm(name))))) return null;
  const { results } = await env.DB.prepare(`SELECT id, name, name_en, aliases, tg_id FROM authors`).all<AuthorRow>();
  const al = (a: AuthorRow) => parseJson<string[]>(a.aliases, []);
  const hit = id
    ? results.find((a) => a.tg_id === id || al(a).includes(id))
    : results.find((a) => !a.tg_id && (norm(a.name) === norm(name) || al(a).some((x) => norm(x) === norm(name))));
  if (hit) {
    // новая подпись того же человека - запомнить как вариант имени
    if (name && !al(hit).includes(name) && norm(hit.name) !== norm(name))
      await env.DB.prepare(`UPDATE authors SET aliases = ? WHERE id = ?`).bind(JSON.stringify([...al(hit), name].slice(-30)), hit.id).run();
    return hit.id;
  }
  const base = slugify(name || id!);
  let slug = base;
  for (let k = 2; results.some((a) => a.id === slug); k++) slug = `${base}-${k}`;
  await env.DB.prepare(`INSERT INTO authors (id, name, aliases, tg_id, auto) VALUES (?, ?, ?, ?, 1)`).bind(slug, name || id, JSON.stringify(name ? [name] : []), id).run();
  return slug;
}

/** Источник репоста: запомнить имя, вернуть признак «бот» */
export async function upsertSource(id: string, name: string) {
  await env.DB.prepare(`INSERT INTO sources (id, name) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name`).bind(id, name.slice(0, 80)).run();
}
