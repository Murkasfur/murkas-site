// Посты: общее для сайта, админки и публикации. Без обращений к базе.

export type Lang = 'ru' | 'en';
export type PlatformKey = 'telegram' | 'bluesky' | 'x' | 'instagram' | 'tiktok' | 'youtube';
export type Platform = {
  key: PlatformKey;
  name: string;
  /** auto = сайт выкладывает сам, copy = готовим текст и файлы, выкладываешь руками */
  mode: 'auto' | 'copy';
  /** Предел длины текста (символы; у Bluesky - графемы) */
  limit: number;
  /** Предел подписи к медиа (Telegram) */
  captionLimit?: number;
  /** Без чего пост на платформе не выйдет */
  needs?: 'media' | 'video';
  /** Язык по умолчанию */
  lang: Lang;
  /** Ставить ли теги хэштегами */
  hashtags: boolean;
  /** Ссылка «открыть платформу» для ручной выкладки */
  open?: (text: string) => string;
  icon: 'telegram' | 'x' | 'tiktok' | 'youtube' | 'link' | 'photo_camera';
};

export const PLATFORMS: Platform[] = [
  { key: 'telegram', name: 'Telegram-канал', mode: 'auto', limit: 4096, captionLimit: 1024, lang: 'ru', hashtags: false, icon: 'telegram' },
  { key: 'bluesky', name: 'Bluesky', mode: 'auto', limit: 300, lang: 'en', hashtags: true, icon: 'link', open: (t) => `https://bsky.app/intent/compose?text=${encodeURIComponent(t)}` },
  { key: 'x', name: 'X', mode: 'copy', limit: 280, lang: 'en', hashtags: true, icon: 'x', open: (t) => `https://x.com/intent/post?text=${encodeURIComponent(t)}` },
  { key: 'instagram', name: 'Instagram', mode: 'copy', limit: 2200, needs: 'media', lang: 'en', hashtags: true, icon: 'photo_camera', open: () => 'https://www.instagram.com/' },
  { key: 'tiktok', name: 'TikTok', mode: 'copy', limit: 2200, needs: 'video', lang: 'en', hashtags: true, icon: 'tiktok', open: () => 'https://www.tiktok.com/upload' },
  { key: 'youtube', name: 'YouTube Shorts', mode: 'copy', limit: 5000, needs: 'video', lang: 'en', hashtags: true, icon: 'youtube', open: () => 'https://studio.youtube.com/' },
];
export const platform = (k: string) => PLATFORMS.find((p) => p.key === k);

/** Хэштег в тексте: #слово (латиница, кириллица, цифры, _) */
const HASHTAG = /(^|[\s(])#[\p{L}\p{N}_]+/gu;

/** Для Telegram: все хэштеги вырезаются (решение Ромы), лишние пробелы убираются */
export const stripHashtags = (t: string) =>
  t.replace(HASHTAG, '$1').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/[ \t]{2,}/g, ' ').trim();

/** «фурри, Toronto Furs» -> ['фурри', 'TorontoFurs'] */
export const parseTags = (s: string | null | undefined) =>
  [...new Set((s ?? '').split(/[,\n]/).map((x) => x.trim().replace(/^#/, '').replace(/\s+/g, '')).filter(Boolean))].slice(0, 30);

export const graphemes = (s: string) => {
  try {
    return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].length;
  } catch {
    return [...s].length;
  }
};

export type PostLike = { lang: Lang; text_ru: string | null; text_en: string | null; tags: string | null };

/** Текст поста на нужном языке (если перевода нет - оригинал) */
export const textIn = (p: PostLike, l: Lang) => (l === 'ru' ? p.text_ru ?? p.text_en : p.text_en ?? p.text_ru) ?? '';

/** Готовый текст для платформы: язык, теги, правила платформы. own = свой текст платформы, если задан */
export function textFor(p: PostLike, pl: Platform, l: Lang, own?: string | null) {
  let t = (own ?? textIn(p, l)).trim();
  if (!pl.hashtags) return stripHashtags(t);
  const tags = parseTags(p.tags).filter((x) => !new RegExp(`#${x}(?![\\p{L}\\p{N}_])`, 'iu').test(t));
  if (tags.length) t = `${t}\n\n${tags.map((x) => `#${x}`).join(' ')}`.trim();
  return t;
}

/** Длина по правилам платформы */
export const lengthFor = (pl: Platform, t: string) => (pl.key === 'bluesky' ? graphemes(t) : [...t].length);

export const VIDEO_EXT = /\.(mp4|mov|webm)$/;
