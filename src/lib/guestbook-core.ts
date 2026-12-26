// Гостевая книга: общее для сайта, админки, бота и скрипта в браузере. Без зависимостей.

/** Значки, которые гость выбирает вместо аватара (имена из Icon.astro) */
export const GB_ICONS = ['pets', 'favorite', 'star', 'celebration', 'cake', 'music_note', 'park', 'flight'] as const;
export type GbIcon = (typeof GB_ICONS)[number];

export const GB = {
  name: 40,
  text: 500,
  reply: 500,
  page: 5,
  adminPage: 30,
  /** сколько ответов под комментариями грузим на одну страницу */
  replies: 200,
  /** Лимиты с одного IP и общий, чтобы бот не завалило уведомлениями */
  perTenMin: 3,
  perDay: 10,
  perHourAll: 60,
} as const;

export type GbEntry = {
  id: string;
  name: string;
  text: string;
  icon: GbIcon;
  lang: string;
  status: 'visible' | 'hidden';
  reply: string | null;
  created_at: string;
  /** null - комментарий верхнего уровня, иначе id комментария, под которым ответ */
  parent_id: string | null;
  likes: number;
  views: number;
};

/** Комментарий с ответами под ним, новые сверху */
export type GbThread = GbEntry & { replies: GbEntry[] };

/** Настройки из админки, KV `guestbook` */
export type GbConfig = { open: boolean; notify: boolean };
export const GB_KEY = 'guestbook';
export const mergeGbConfig = (raw: unknown): GbConfig => {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<GbConfig>;
  return { open: r.open !== false, notify: r.notify !== false };
};

export const gbIcon = (v: unknown): GbIcon => ((GB_ICONS as readonly unknown[]).includes(v) ? (v as GbIcon) : 'pets');

/** Чистим текст гостя: невидимые управляющие символы, «залго» и простыни пустых строк */
export function cleanText(v: unknown, multiline: boolean): string {
  if (typeof v !== 'string') return '';
  const s = v
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, ' ')
    .replace(/(\p{Mn}{3})\p{Mn}+/gu, '$1');
  return (multiline ? s.replace(/[ ]+\n/g, '\n').replace(/\n{3,}/g, '\n\n') : s.replace(/\s+/g, ' ')).trim();
}
