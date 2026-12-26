// Тексты и ленты кадров главной портфолио. Цены, проекты, ссылки и статус
// берутся из src/data/portfolio.ts и админки - здесь только то, что есть лишь на главной.
import type { L } from './portfolio';

export type Frame = {
  src: string;
  w: number;
  h: number;
  caption: L;
  /** low - кадр пониже остальных, wide - очень длинный */
  size?: 'low' | 'wide';
};

/** Лента кадров по slug проекта. Нет ленты - берутся обычные фото проекта */
export const strips: Record<string, { intro: L; frames: Frame[] }> = {
  'murkas-net': {
    intro: {
      en: 'My own site, from the first arrow in the user flow to the bot that runs it.',
      ru: 'Мой сайт: от первой стрелки в сценарии до бота, который им управляет.',
    },
    frames: [
      { src: '/portfolio/murkas-net/home.webp', w: 1440, h: 900, caption: { en: 'The live site', ru: 'Живой сайт' } },
      { src: '/portfolio/home/m-flow.webp', w: 1200, h: 815, size: 'low', caption: { en: 'It started as seven user flows', ru: 'Началось с семи сценариев' } },
      { src: '/portfolio/home/m-kit.webp', w: 1504, h: 646, size: 'low', caption: { en: 'Then my own component kit', ru: 'Потом свой набор компонентов' } },
      { src: '/portfolio/murkas-net/mobile.webp', w: 375, h: 812, caption: { en: 'Same thing on a phone', ru: 'То же на телефоне' } },
      { src: '/portfolio/murkas-net/photos.webp', w: 1440, h: 900, caption: { en: 'Guests upload their photos', ru: 'Гости загружают свои фото' } },
      { src: '/portfolio/murkas-net/characters.webp', w: 1440, h: 900, size: 'low', caption: { en: 'Two characters, two themes', ru: 'Два персонажа, две темы' } },
    ],
  },
  'unimice-id': {
    intro: {
      en: 'One login for a whole Minecraft community. UI/UX with every state drawn.',
      ru: 'Один вход для всего Minecraft-сообщества. UI/UX, где нарисовано каждое состояние.',
    },
    frames: [
      { src: '/portfolio/home/u-login.webp', w: 1600, h: 1011, caption: { en: 'What people see', ru: 'Что видят люди' } },
      { src: '/portfolio/unimice-id/process-flow.webp', w: 1600, h: 928, size: 'low', caption: { en: 'What’s behind it', ru: 'Что за этим стоит' } },
      { src: '/portfolio/home/u-phones.webp', w: 1600, h: 1115, caption: { en: 'On a phone', ru: 'На телефоне' } },
      { src: '/portfolio/home/u-states.webp', w: 1843, h: 315, size: 'wide', caption: { en: 'Every error has its own screen', ru: 'У каждой ошибки свой экран' } },
      { src: '/portfolio/home/u-sess.webp', w: 1400, h: 1109, caption: { en: 'Down to active sessions', ru: 'Вплоть до активных сессий' } },
    ],
  },
};

/** Три дольки с ценами: key - строка из pricing.rows, from подставляется оттуда */
type Slice = { kind: 'design' | 'both' | 'code'; title: L; text: L; rows: { key: string; label: L }[] };
export const slices: Slice[] = [
  {
    kind: 'design',
    title: { en: 'Design', ru: 'Дизайн' },
    text: { en: 'In Figma: flows, screens, components. You get the file.', ru: 'В Figma: сценарии, экраны, компоненты. Файл остаётся у тебя.' },
    rows: [
      { key: 'landing-design', label: { en: 'Landing page', ru: 'Лендинг' } },
      { key: 'screens', label: { en: 'One app screen', ru: 'Экран приложения' } },
      { key: 'uikit', label: { en: 'Design system', ru: 'Дизайн-система' } },
    ],
  },
  {
    kind: 'both',
    title: { en: 'Both', ru: 'Целиком' },
    text: { en: 'Flows, design, code and launch. One person from start to finish.', ru: 'Сценарии, дизайн, код и запуск. Один человек от начала до конца.' },
    rows: [
      { key: 'landing', label: { en: 'Landing page', ru: 'Лендинг' } },
      { key: 'website', label: { en: 'Website, 3-7 pages', ru: 'Сайт, 3-7 страниц' } },
    ],
  },
  {
    kind: 'code',
    title: { en: '<code>', ru: '<код>' },
    text: { en: 'From your Figma to a live page. TypeScript, Astro, Cloudflare.', ru: 'Из твоей Figma в живую страницу. TypeScript, Astro, Cloudflare.' },
    rows: [
      { key: 'frontend', label: { en: 'One page, responsive', ru: 'Адаптивная страница' } },
      { key: 'cms', label: { en: 'Webflow or WordPress', ru: 'Webflow, WordPress' } },
    ],
  },
];

type Text = {
  designer: string; coder: string; h1: string; sayDesign: [string, string]; sayCode: [string, string]; seam: string;
  /** фраза «Обо мне»: слова загораются при прокрутке, f - розовое, s - моноширинное */
  phrase: { t: string; k?: 'f' | 's' }[];
  bio: string; open: string; screens: string; pick: [string, string]; prices: (hourly: string) => string;
  project: string; bite: string; telegram: string; tipBite: string; tipBreak: string; allPrices: string; lang: string;
};
export const home: Record<'en' | 'ru', Text> = {
  en: {
    designer: 'designer', coder: '<coder>', h1: 'Roma Stirmanov, designer and coder',
    sayDesign: ['I draw it in Figma:', 'flows and screens.'], sayCode: ['Then I build it myself:', 'Astro, TypeScript.'],
    seam: 'Move the cut between design and code',
    phrase: [{ t: 'Usually one person draws it and another rebuilds it. I do both halves, so what you see in' }, { t: 'Figma', k: 'f' }, { t: 'is what' }, { t: 'ships.', k: 's' }],
    bio: 'I’m Roma, from Moscow, now in Toronto. Three years of interfaces in Figma, now also studying Computer Programming at George Brown.',
    open: 'Open project', screens: 'screens',
    pick: ['Pick a', 'slice'], prices: (h) => `Starting prices in USD, or ${h} an hour.`,
    project: 'Got a project?', bite: 'Write to me, or just take a bite.', telegram: 'Write on Telegram',
    tipBite: 'Take a bite', tipBreak: 'Click to break it', allPrices: 'All prices', lang: 'Русская версия',
  },
  ru: {
    designer: 'дизайнер', coder: '<кодер>', h1: 'Roma Stirmanov, дизайнер и кодер',
    sayDesign: ['Рисую в Figma:', 'сценарии и экраны.'], sayCode: ['Потом сам собираю:', 'Astro, TypeScript.'],
    seam: 'Сдвинуть разрез между дизайном и кодом',
    phrase: [{ t: 'Обычно один человек рисует, а другой собирает заново. Я делаю обе половины: что нарисовано в' }, { t: 'Figma,', k: 'f' }, { t: 'то и' }, { t: 'работает.', k: 's' }],
    bio: 'Я Рома, из Москвы, сейчас в Торонто. Три года рисую интерфейсы в Figma, а теперь ещё учусь на Computer Programming в George Brown.',
    open: 'Открыть проект', screens: 'экраны',
    pick: ['Выбери', 'дольку'], prices: (h) => `Цены от, в долларах США. Или ${h} в час.`,
    project: 'Есть проект?', bite: 'Напиши мне или просто откуси кусочек.', telegram: 'Написать в Telegram',
    tipBite: 'Откуси', tipBreak: 'Кликни - сломается', allPrices: 'Все цены', lang: 'English version',
  },
};
