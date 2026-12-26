// Соцсети: заготовки площадок (иконка, название, адрес профиля) и разбор ссылок.
// Без Cloudflare-импортов: файл нужен и серверу, и скрипту формы в админке.
import type { IconName } from '../components/Icon.astro';

/** home = плитка на главной и строка во «Все ссылки», list = только «Все ссылки», off = скрыта */
export const PLACES = ['home', 'list', 'off'] as const;
export type Place = (typeof PLACES)[number];

/** Есть href - открывается ссылка, есть copy - по нажатию копируется ник */
export type Social = { id: string; icon: IconName; label: string; handle: string; href?: string; copy?: string; place: Place };

type Preset = {
  icon: IconName;
  label: string;
  /** домены площадки: по ним иконка находится сама */
  hosts?: string[];
  /** адрес профиля, {} = ник. Нет адреса - ник копируется (Discord) */
  url?: string;
  /** ник показывается с @ */
  at?: boolean;
};

export const PRESETS: Preset[] = [
  { icon: 'telegram', label: 'Telegram', hosts: ['t.me', 'telegram.me'], url: 'https://t.me/{}', at: true },
  { icon: 'discord', label: 'Discord', hosts: ['discord.gg', 'discord.com'] },
  { icon: 'github', label: 'GitHub', hosts: ['github.com'], url: 'https://github.com/{}' },
  { icon: 'tiktok', label: 'TikTok', hosts: ['tiktok.com'], url: 'https://www.tiktok.com/@{}', at: true },
  { icon: 'youtube', label: 'YouTube', hosts: ['youtube.com', 'youtu.be'], url: 'https://www.youtube.com/@{}', at: true },
  { icon: 'x', label: 'X', hosts: ['x.com', 'twitter.com'], url: 'https://x.com/{}', at: true },
  { icon: 'instagram', label: 'Instagram', hosts: ['instagram.com'], url: 'https://www.instagram.com/{}', at: true },
  { icon: 'bluesky', label: 'Bluesky', hosts: ['bsky.app'], url: 'https://bsky.app/profile/{}', at: true },
  { icon: 'threads', label: 'Threads', hosts: ['threads.net', 'threads.com'], url: 'https://www.threads.net/@{}', at: true },
  { icon: 'vk', label: 'VK', hosts: ['vk.com', 'vk.ru'], url: 'https://vk.com/{}' },
  { icon: 'facebook', label: 'Facebook', hosts: ['facebook.com', 'fb.com'], url: 'https://www.facebook.com/{}' },
  { icon: 'reddit', label: 'Reddit', hosts: ['reddit.com'], url: 'https://www.reddit.com/user/{}' },
  { icon: 'mastodon', label: 'Mastodon', hosts: ['mastodon.social'], url: 'https://mastodon.social/@{}', at: true },
  { icon: 'tumblr', label: 'Tumblr', hosts: ['tumblr.com'], url: 'https://www.tumblr.com/{}' },
  { icon: 'pinterest', label: 'Pinterest', hosts: ['pinterest.com'], url: 'https://www.pinterest.com/{}' },
  { icon: 'snapchat', label: 'Snapchat', hosts: ['snapchat.com'], url: 'https://www.snapchat.com/add/{}' },
  { icon: 'whatsapp', label: 'WhatsApp', hosts: ['wa.me', 'whatsapp.com'] },
  { icon: 'signal', label: 'Signal', hosts: ['signal.me', 'signal.group'] },
  { icon: 'furaffinity', label: 'FurAffinity', hosts: ['furaffinity.net'], url: 'https://www.furaffinity.net/user/{}' },
  { icon: 'deviantart', label: 'DeviantArt', hosts: ['deviantart.com'], url: 'https://www.deviantart.com/{}' },
  { icon: 'artstation', label: 'ArtStation', hosts: ['artstation.com'], url: 'https://www.artstation.com/{}' },
  { icon: 'pixiv', label: 'pixiv', hosts: ['pixiv.net'] },
  { icon: 'behance', label: 'Behance', hosts: ['behance.net'], url: 'https://www.behance.net/{}' },
  { icon: 'dribbble', label: 'Dribbble', hosts: ['dribbble.com'], url: 'https://dribbble.com/{}' },
  { icon: 'figma', label: 'Figma', hosts: ['figma.com'], url: 'https://www.figma.com/@{}', at: true },
  { icon: 'gitlab', label: 'GitLab', hosts: ['gitlab.com'], url: 'https://gitlab.com/{}' },
  { icon: 'habr', label: 'Хабр', hosts: ['habr.com'], url: 'https://habr.com/ru/users/{}' },
  { icon: 'twitch', label: 'Twitch', hosts: ['twitch.tv'], url: 'https://www.twitch.tv/{}' },
  { icon: 'steam', label: 'Steam', hosts: ['steamcommunity.com'], url: 'https://steamcommunity.com/id/{}' },
  { icon: 'vrchat', label: 'VRChat', hosts: ['vrchat.com'] },
  { icon: 'roblox', label: 'Roblox', hosts: ['roblox.com'] },
  { icon: 'epicgames', label: 'Epic Games', hosts: ['epicgames.com'] },
  { icon: 'playstation', label: 'PlayStation', hosts: ['playstation.com'] },
  { icon: 'modrinth', label: 'Modrinth', hosts: ['modrinth.com'], url: 'https://modrinth.com/user/{}' },
  { icon: 'itchio', label: 'itch.io', hosts: ['itch.io'], url: 'https://{}.itch.io' },
  { icon: 'spotify', label: 'Spotify', hosts: ['spotify.com'], url: 'https://open.spotify.com/user/{}' },
  { icon: 'soundcloud', label: 'SoundCloud', hosts: ['soundcloud.com'], url: 'https://soundcloud.com/{}' },
  { icon: 'applemusic', label: 'Apple Music', hosts: ['music.apple.com'] },
  { icon: 'patreon', label: 'Patreon', hosts: ['patreon.com'], url: 'https://www.patreon.com/{}' },
  { icon: 'boosty', label: 'Boosty', hosts: ['boosty.to'], url: 'https://boosty.to/{}' },
  { icon: 'kofi', label: 'Ko-fi', hosts: ['ko-fi.com'], url: 'https://ko-fi.com/{}' },
  // общие, если площадки нет в списке
  { icon: 'mail', label: 'Почта' },
  { icon: 'language', label: 'Сайт' },
  { icon: 'link', label: 'Ссылка' },
  { icon: 'pets', label: 'Лапка' },
  { icon: 'star', label: 'Звезда' },
  { icon: 'favorite', label: 'Сердце' },
];

export const presetOf = (icon: string | null | undefined) => PRESETS.find((p) => p.icon === icon);

export const MAX_SOCIALS = 40;
/** Столько плиток помещается в карточку на главной вместе с «Все ссылки» (сетка 4 x 2) */
export const MAX_HOME = 7;

const EMAIL = /^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/;

const presetByHost = (host: string) => PRESETS.find((p) => p.hosts?.some((h) => host === h || host.endsWith(`.${h}`)));

/** Строка -> адрес, если это ссылка (https:// можно не писать). Другие схемы вроде javascript: не проходят */
function toUrl(raw: string, icon?: string): URL | null {
  const scheme = /^[a-z][a-z0-9+.-]*:/i.test(raw);
  if (scheme && !/^https?:\/\//i.test(raw)) return null;
  let u: URL;
  try {
    u = new URL(scheme ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (!u.hostname.includes('.')) return null;
  // «murkas.fur» может быть и ником, поэтому без https:// нужен знакомый домен, путь или общая иконка
  const generic = !!icon && !presetOf(icon)?.hosts && icon !== 'mail';
  return scheme || raw.includes('/') || presetByHost(u.hostname) || generic ? u : null;
}

/** Ник из адреса профиля: последний кусок пути. У общих ссылок показываем адрес целиком */
function handleFrom(u: URL, p: Preset | undefined): string {
  const bare = (u.hostname.replace(/^www\./, '') + u.pathname).replace(/\/+$/, '');
  if (!p?.url) return bare;
  if (p.icon === 'itchio') return u.hostname.split('.')[0];
  let last = u.pathname.split('/').filter(Boolean).pop() ?? '';
  try {
    last = decodeURIComponent(last);
  } catch {
    /* оставляем как есть */
  }
  last = last.replace(/^@/, '');
  return last ? (p.at ? `@${last}` : last) : bare;
}

export type Target = { icon: IconName; label: string; handle: string; href?: string; copy?: string };

/**
 * «Ссылка или ник» -> всё остальное. icon - выбранная заготовка; без неё она находится по домену.
 * null = не похоже ни на ссылку, ни на ник.
 */
export function resolveTarget(value: string, icon?: string | null): Target | null {
  const raw = value.trim();
  if (!raw) return null;
  const chosen = presetOf(icon);
  const mail = raw.replace(/^mailto:/i, '');
  if (EMAIL.test(mail) && (!chosen?.hosts || /^mailto:/i.test(raw))) {
    const p = chosen ?? presetOf('mail')!;
    return { icon: p.icon, label: p.label, handle: mail, href: `mailto:${mail}` };
  }
  const u = toUrl(raw, chosen?.icon);
  if (u) {
    const byHost = presetByHost(u.hostname);
    const p = chosen ?? byHost ?? presetOf('link')!;
    return { icon: p.icon, label: p.label, handle: handleFrom(u, byHost), href: u.href };
  }
  // ник: у площадки с адресом профиля собираем ссылку, иначе ник копируется
  if (!chosen || /^[a-z][a-z0-9+.-]*:/i.test(raw)) return null;
  const nick = raw.replace(/^@/, '');
  if (!nick) return null;
  if (!chosen.url) return { icon: chosen.icon, label: chosen.label, handle: nick, copy: nick };
  if (/[\s/?#]/.test(nick)) return null;
  return { icon: chosen.icon, label: chosen.label, handle: chosen.at ? `@${nick}` : nick, href: chosen.url.replace('{}', encodeURIComponent(nick)) };
}

const s = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Проверить одну запись (из формы или из KV) */
export function cleanSocial(raw: unknown): Social | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const t = resolveTarget(s(r.href, 500) || s(r.copy, 100), s(r.icon, 30));
  if (!t) return null;
  // сохранённый ник остаётся ником, даже если у площадки позже появится адрес профиля
  const target = s(r.copy, 100) && !s(r.href, 500) ? { copy: s(r.copy, 100) } : t.href ? { href: t.href } : { copy: t.copy };
  return {
    id: s(r.id, 40),
    icon: t.icon,
    label: s(r.label, 30) || t.label,
    handle: s(r.handle, 80) || t.handle,
    ...target,
    place: (PLACES as readonly unknown[]).includes(r.place) ? (r.place as Place) : 'home',
  };
}

export function cleanSocials(raw: unknown): Social[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(cleanSocial).filter((x): x is Social => !!x && !!x.id).slice(0, MAX_SOCIALS);
}
