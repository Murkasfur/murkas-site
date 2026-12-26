// Вишлист подарков: типы, категории и деньги. Без cloudflare:workers - подключают и сервер, и браузер.

export type GiftStatus = 'draft' | 'live' | 'done';
export type GiftRow = {
  id: string; title: string; title_en: string | null; note: string | null; note_en: string | null;
  link: string | null; image: string | null; price: number | null; category: string;
  want: number; shared: number; status: GiftStatus; done_by: string | null; position: number;
};

/** Сколько уже занято: t - взяли целиком, s - сумма в центах, n - сколько человек скинулось,
 *  o - кто-то уже взялся собрать деньги и купить (сам контакт здесь не отдаётся) */
export type GiftState = { t?: 1; s?: number; n?: number; o?: 1 };

/** «@lis», «t.me/lis», «https://t.me/lis» -> «lis» */
export function parseTelegram(v: string | null | undefined): string | null {
  const s = (v ?? '').trim().replace(/^(https?:\/\/)?(t|telegram)\.me\//i, '').replace(/^@/, '').replace(/\/$/, '');
  return /^[a-z]\w{3,31}$/i.test(s) ? s : null;
}

export const CATEGORIES = {
  fursuit: { ru: 'Фурсьют', en: 'Fursuit' },
  tech: { ru: 'Техника', en: 'Tech' },
  home: { ru: 'Дом', en: 'Home' },
  travel: { ru: 'Путешествия', en: 'Travel' },
  games: { ru: 'Игры', en: 'Games' },
  other: { ru: 'Разное', en: 'Other' },
} as const;
export type Category = keyof typeof CATEGORIES;
export const isCategory = (v: string): v is Category => Object.hasOwn(CATEGORIES, v);

export const STATUSES: Record<GiftStatus, string> = { draft: 'Черновик', live: 'На странице', done: 'Подарено' };
/** Больше этой суммы за один раз не принимаем, это точно опечатка */
export const MAX_CENTS = 10_000_000;

/** «35», «1 299,90», «$1,299.90» -> центы */
export function parsePrice(v: string | null | undefined): number | null {
  let s = (v ?? '').replace(/[^\d.,]/g, '');
  if (!s) return null;
  // последний разделитель с 1-2 цифрами после него - копейки, остальные делят тысячи
  const m = /[.,](\d{1,2})$/.exec(s);
  const cents = m ? m[1].padEnd(2, '0') : '00';
  if (m) s = s.slice(0, m.index);
  const n = Number(s.replace(/[.,]/g, '') || '0') * 100 + Number(cents);
  return Number.isSafeInteger(n) && n > 0 && n <= MAX_CENTS ? n : null;
}

export const money = (cents: number) => `$${(cents / 100).toLocaleString('en-CA', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

export function shopName(link: string | null): string {
  try {
    return link ? new URL(link).hostname.replace(/^www\./, '') : '';
  } catch {
    return '';
  }
}

export function cleanLink(v: string | null | undefined): string | null {
  try {
    const u = new URL((v ?? '').trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href.slice(0, 1000) : null;
  } catch {
    return null;
  }
}
