// Общие настройки сайта. maintenance, статусы страниц и «Сейчас» здесь -
// только значения по умолчанию: живые лежат в Cloudflare KV и меняются
// ботом (/maintenance, /page, /now). См. src/lib/settings-core.ts

import type { Social } from '../lib/socials-core';

export const site = {
  /** true = весь сайт показывает заглушку «Сайт ненадолго закрыт» */
  maintenance: false,
  version: '0.1.0',
  email: 'furry@murkas.net',
  /** Статус в карточке «Сейчас» по умолчанию. Живой меняется ботом: /now */
  now: { ru: 'Отдыхаю', en: 'Chilling' },
};

export type PageKey = 'home' | 'characters' | 'fursuits' | 'posts' | 'events' | 'photos' | 'arts' | 'guestbook' | 'portfolio';
export type PageStatus = 'live' | 'wip';

/** Порядок = порядок в навбаре. `wip` = страница показывает заглушку «Страница ещё в работе». */
export const pages: { key: PageKey; path: string; status: PageStatus }[] = [
  { key: 'home', path: '/', status: 'live' },
  { key: 'characters', path: '/characters', status: 'wip' },
  { key: 'fursuits', path: '/fursuits', status: 'wip' },
  { key: 'posts', path: '/posts', status: 'wip' },
  { key: 'events', path: '/events', status: 'live' },
  { key: 'photos', path: '/photos', status: 'live' },
  { key: 'arts', path: '/arts', status: 'live' },
  { key: 'guestbook', path: '/guestbook', status: 'live' },
  { key: 'portfolio', path: '/portfolio', status: 'live' },
];

export const pageStatus = (key: PageKey) => pages.find((p) => p.key === key)?.status ?? 'live';

// Соцсети по умолчанию. Живой список лежит в Cloudflare KV и меняется в /admin/socials.
// У Discord нет публичной ссылки по нику, поэтому там copy: по нажатию ник копируется в буфер
export const socials: Social[] = [
  { id: 'telegram', icon: 'telegram', label: 'Telegram', href: 'https://t.me/Murkasfur', handle: '@Murkasfur', place: 'home' },
  { id: 'discord', icon: 'discord', label: 'Discord', copy: 'koshyara', handle: 'koshyara', place: 'home' },
  { id: 'tiktok', icon: 'tiktok', label: 'TikTok', href: 'https://www.tiktok.com/@murkasredpanda', handle: '@murkasredpanda', place: 'home' },
  { id: 'youtube', icon: 'youtube', label: 'YouTube', href: 'https://www.youtube.com/@Koshyaraa', handle: '@Koshyaraa', place: 'home' },
  { id: 'x', icon: 'x', label: 'X', href: 'https://x.com/Murkasfur', handle: '@Murkasfur', place: 'home' },
  { id: 'github', icon: 'github', label: 'GitHub', href: 'https://github.com/Murkasfur', handle: 'Murkasfur', place: 'home' },
];
