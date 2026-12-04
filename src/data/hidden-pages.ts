// Скрытые страницы сайта: их нет в навбаре, они «улетают» из Терминала М (/terminal).
// Новая скрытая страница = одна запись здесь: она сама появится на табло и получит посадочный.

export type BoardLang = 'ru' | 'en' | 'fr' | 'zh';

export type HiddenPage = {
  /** Путь без языка: /ikea -> /ikea и /ru/ikea */
  path: string;
  /** Номер рейса Murkas Air */
  no: string;
  /** «Код аэропорта» назначения, 3 буквы */
  code: string;
  gate: string;
  seat: string;
  zone: string;
  /** Время вылета на табло */
  time: string;
  /** Направление на всех языках табло */
  dest: Record<BoardLang, string>;
  /** Мелкая подпись на посадочном */
  fact?: { ru: string; en: string };
};

export const hiddenPages: HiddenPage[] = [
  {
    path: '/ikea',
    no: 'MK001',
    code: 'IKA',
    gate: 'A1',
    seat: '01A',
    zone: '1',
    time: '03:40',
    dest: { ru: 'Все ИКЕА мира', en: 'Every IKEA in the world', fr: 'Tous les IKEA du monde', zh: '全球宜家' },
    fact: { ru: '563 магазина', en: '563 stores' },
  },
  {
    path: '/countries',
    no: 'MK002',
    code: 'WLD',
    gate: 'A2',
    seat: '02C',
    zone: '2',
    time: '03:55',
    dest: { ru: 'Где я был', en: "Where I've been", fr: 'Où je suis allé', zh: '我去过的地方' },
    fact: { ru: '194 страны', en: '194 countries' },
  },
  {
    path: '/wishlist',
    no: 'MK003',
    code: 'FTR',
    gate: 'A3',
    seat: '03F',
    zone: '3',
    time: '04:10',
    dest: { ru: 'Хочу в будущем', en: 'Future wishlist', fr: 'Mes envies pour le futur', zh: '未来心愿' },
    fact: { ru: 'Лента 3', en: 'Carousel 3' },
  },
];
