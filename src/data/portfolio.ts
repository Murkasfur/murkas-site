// Всё содержимое портфолио (portfolio.murkas.net) в одном месте.
//
// Как добавить проект: скопируй любой объект из `projects` ниже, поменяй slug
// (он же адрес страницы: /<slug>), тексты и фото - и сделай push.
// Фото кладутся в public/portfolio/<slug>/ и указываются как '/portfolio/<slug>/1.webp'.
// Подойдёт и любая ссылка, в том числе на R2 (/media/...).
//
// Текст можно писать одной строкой (будет одинаковым на обоих языках)
// или объектом { en: '...', ru: '...' }.
//
// Сайт читает эти данные через getPortfolio() (src/lib/portfolio.ts), а не напрямую:
// позже туда можно добавить проекты из KV/D1, которые присылает Telegram-бот,
// и страницы ничего не заметят.

export type L = string | { en: string; ru: string };

export type Role = 'design' | 'frontend' | 'backend' | 'full' | 'dev' | 'hardware';

export type Photo = {
  /** путь или ссылка на картинку; пусто = заглушка */
  src?: string;
  title?: L;
  caption?: L;
  /** когда сделано, например 'Nov 2026' */
  made?: L;
  /** ссылка «Open in Figma» для этого кадра */
  figma?: string;
};

export type Metric = { value: string; label: L };

export type Project = {
  slug: string;
  title: string;
  /** короткое описание для карточек */
  short: L;
  /** описание под заголовком на странице проекта и в карусели */
  description: L;
  /** «Nov 2026 - now», «2025» */
  when: L;
  /** для сортировки: 'YYYY-MM' */
  sort: string;
  year: string;
  roles: Role[];
  /** «Solo: design & development» */
  roleText: L;
  stackShort: string;
  tags: string[];
  metrics?: Metric[];
  live?: string;
  figma?: string;
  github?: string;
  /** на главной в карусели «Selected work» */
  featured?: boolean;
  /** сколько первых фото считаются главными (карусель на странице проекта) */
  mainPhotos?: number;
  photos: Photo[];
  /** блоки страницы проекта; пустые не показываются */
  problem?: L;
  did?: { title: L; text: L }[];
  /** about - подпись к картинке процесса в окне просмотра */
  process?: { intro?: L; steps: { caption: L; photo?: string; about?: L }[] };
  result?: { title: L; text: L }[];
};

export type Level = 'junior' | 'middle' | 'senior';

export type Skill = {
  name: string;
  group: 'design' | 'dev';
  /** уровень показывается только там, где он указан */
  level?: Level;
  years?: string;
  about?: L;
  /** slug проектов, где навык использовался */
  used?: string[];
};

export type LearningKind = 'education' | 'course' | 'certificate';
export type Learning = {
  title: L;
  where: L;
  when: string;
  kind: LearningKind;
  /** короткая пометка в списке, например «certificate» */
  note?: L;
  about?: L;
  tags?: string[];
  links?: { label: L; href: string }[];
};

/* ------------------------------------------------------------------ */

export const profile = {
  name: 'Roma Stirmanov',
  email: 'ilyastirmanov@gmail.com',
  /** null = кнопка скрыта. Положи PDF в public/ и укажи '/roma-stirmanov-cv.pdf' */
  cv: null as string | null,
  telegram: { href: 'https://t.me/Murkasfur', handle: '@Murkasfur' },
  github: { href: 'https://github.com/Murkasfur', handle: 'Murkasfur' },
  /** null = ссылка скрыта, пока нет адреса */
  linkedin: null as null | { href: string; handle: string },
  upwork: null as null | { href: string; handle: L },
  fursona: 'https://murkas.net',
  rate: { from: 25, to: 35, currency: 'USD' },
  status: {
    en: 'Open to freelance & part-time roles',
    ru: 'Открыт к фрилансу и part-time работе',
  } as L,
  stats: [
    { value: '3 yrs', label: { en: 'designing in Figma', ru: 'дизайню в Figma' } },
    { value: '10k+', label: { en: 'lines of code shipped', ru: 'строк кода в проде' } },
    { value: '4', label: { en: 'projects end to end', ru: 'проекта целиком' } },
  ] as Metric[],
  facts: [
    { label: { en: 'Based in', ru: 'Где' }, value: { en: 'Toronto, Canada · open to remote', ru: 'Торонто, Канада · можно удалённо' } },
    { label: { en: 'Languages', ru: 'Языки' }, value: { en: 'Russian · English', ru: 'Русский · английский' } },
    { label: { en: 'Focus', ru: 'Фокус' }, value: { en: 'Design systems, web apps, bots', ru: 'Дизайн-системы, веб-приложения, боты' } },
    { label: { en: 'Outside work', ru: 'Вне работы' }, value: { en: 'Guitar, motorcycles, fursuits & stickers', ru: 'Гитара, мотоциклы, фурсьюты и стикеры' } },
  ] as { label: L; value: L }[],
};

/** Чипы «Стек» на странице всех работ. Совпадение по части тега: «Cloudflare» найдёт «Cloudflare Workers» */
export const stackFilters = ['Figma', 'TypeScript', 'Astro', 'Cloudflare', 'Python', 'Telegram', 'ESP32', 'C++'];

export const skills: Skill[] = [
  {
    name: 'Figma',
    group: 'design',
    level: 'middle',
    years: '3 yrs',
    about: {
      en: 'Design systems with variables and modes, auto layout, components with variants, prototypes and dev handoff.',
      ru: 'Дизайн-системы на переменных и режимах, auto layout, компоненты с вариантами, прототипы и передача в разработку.',
    },
    used: ['murkas-net', 'unimice-id'],
  },
  {
    name: 'Material 3',
    group: 'design',
    about: { en: 'My own M3 kit: tokens, light and dark themes, components.', ru: 'Свой M3-кит: токены, светлая и тёмная темы, компоненты.' },
    used: ['murkas-net'],
  },
  {
    name: 'Design systems',
    group: 'design',
    about: { en: 'Tokens first, then components and states - so code matches design 1:1.', ru: 'Сначала токены, потом компоненты и состояния - чтобы код совпадал с макетом 1:1.' },
    used: ['murkas-net', 'unimice-id'],
  },
  { name: 'Prototyping', group: 'design', about: { en: 'Clickable flows to test ideas before code.', ru: 'Кликабельные прототипы, чтобы проверить идею до кода.' }, used: ['unimice-id'] },
  { name: 'User flows', group: 'design', about: { en: 'Maps of every path a user can take, including errors.', ru: 'Схемы всех путей пользователя, включая ошибки.' }, used: ['murkas-net', 'unimice-id'] },
  { name: 'UI/UX', group: 'design', used: ['murkas-net', 'unimice-id'] },
  { name: 'TypeScript', group: 'dev', about: { en: 'Site, API and the Telegram bot are all TypeScript.', ru: 'Сайт, API и Telegram-бот - всё на TypeScript.' }, used: ['murkas-net'] },
  { name: 'JavaScript', group: 'dev', used: ['murkas-net'] },
  { name: 'Astro', group: 'dev', about: { en: 'SSR pages on Cloudflare Workers, i18n, islands of client code.', ru: 'SSR-страницы на Cloudflare Workers, i18n, точечный клиентский код.' }, used: ['murkas-net'] },
  { name: 'Python', group: 'dev', about: { en: 'Bots and automation.', ru: 'Боты и автоматизация.' }, used: ['telegram-ai-bot'] },
  { name: 'Bash', group: 'dev', about: { en: 'Scripts and a menu app for a group project at college.', ru: 'Скрипты и меню-приложение для группового проекта в колледже.' } },
  { name: 'SQL', group: 'dev', about: { en: 'D1 (SQLite) schema and queries.', ru: 'Схема и запросы в D1 (SQLite).' }, used: ['murkas-net'] },
  { name: 'Cloudflare Workers', group: 'dev', about: { en: 'Workers, D1, R2, KV, image resizing, service bindings.', ru: 'Workers, D1, R2, KV, ресайз картинок, service bindings.' }, used: ['murkas-net'] },
  { name: 'Git & GitHub', group: 'dev', used: ['murkas-net', 'telegram-ai-bot', 'protogen-helmet'] },
  { name: 'C++', group: 'dev', about: { en: 'ESP32 firmware with PlatformIO.', ru: 'Прошивка ESP32 на PlatformIO.' }, used: ['protogen-helmet'] },
];

export const learning: Learning[] = [
  {
    title: 'Computer Programming (T186)',
    where: 'George Brown Polytechnic · Toronto',
    when: '2026 - now',
    kind: 'education',
    about: {
      en: 'Two-year diploma: programming fundamentals, web development, databases and Linux. Group projects every term - currently a Bash menu app with a team of three.',
      ru: 'Двухлетний диплом: основы программирования, веб, базы данных и Linux. Групповые проекты каждый семестр - сейчас Bash-приложение с меню в команде из трёх человек.',
    },
    tags: ['Java', 'Web', 'Databases', 'Linux'],
  },
  {
    title: 'English Pathway Level 3',
    where: 'ILAC International College',
    when: '2026',
    kind: 'certificate',
    note: { en: 'certificate', ru: 'сертификат' },
  },
  {
    title: { en: 'Specialized IT class', ru: 'Профильный IT-класс' },
    where: { en: 'School in Moscow', ru: 'Школа в Москве' },
    when: 'Earlier',
    kind: 'education',
    about: { en: 'A school class with a deep informatics program.', ru: 'Школьный класс с углублённой информатикой.' },
  },
  // Курсы добавляй сюда, например:
  // { title: 'UX Design', where: 'Coursera', when: '2024', kind: 'course', links: [{ label: 'Certificate', href: 'https://...' }] },
];

export const process = [
  { title: { en: 'Research & design', ru: 'Исследование и дизайн' }, text: { en: 'I start with who will use it, then sketch flows and screens in Figma.', ru: 'Начинаю с того, кто будет этим пользоваться, потом рисую сценарии и экраны в Figma.' } },
  { title: { en: 'Design system', ru: 'Дизайн-система' }, text: { en: 'Tokens, components and states first - so the code later matches 1:1.', ru: 'Сначала токены, компоненты и состояния - чтобы потом код совпал 1:1.' } },
  { title: { en: 'Build & ship', ru: 'Сборка и запуск' }, text: { en: 'I build the frontend myself - and the backend too, when it’s a whole product.', ru: 'Фронтенд собираю сам - и бэкенд тоже, если это продукт целиком.' } },
] as { title: L; text: L }[];

export const services = [
  {
    key: 'design',
    title: { en: 'Design', ru: 'Дизайн' },
    text: { en: 'UI/UX in Figma: flows, screens, prototypes and a design system your devs can use.', ru: 'UI/UX в Figma: сценарии, экраны, прототипы и дизайн-система, с которой удобно разработчикам.' },
    tags: ['Research', 'Flows', 'UI', 'Design system'],
  },
  {
    key: 'frontend',
    title: { en: 'Frontend', ru: 'Фронтенд' },
    text: { en: 'I turn your designs into a fast, responsive interface - pixel-accurate and accessible.', ru: 'Превращаю макеты в быстрый адаптивный интерфейс - точно по пикселям и доступный.' },
    tags: ['HTML/CSS', 'TypeScript', 'Astro', 'Responsive'],
  },
  {
    key: 'full',
    best: true,
    title: { en: 'Full project', ru: 'Проект целиком' },
    text: { en: 'Design, frontend and backend from one person: no handoff losses, one owner for the whole product.', ru: 'Дизайн, фронтенд и бэкенд от одного человека: ничего не теряется при передаче, один ответственный за весь продукт.' },
    tags: ['Design', 'Frontend', 'Backend', 'Deploy'],
  },
] as { key: string; best?: boolean; title: L; text: L; tags: string[] }[];

/* ---------------- Work with me: фриланс и найм ---------------- */
/** Карточка «Freelance» на главной */
export const freelance = {
  text: {
    en: 'Design, frontend or the whole project - custom code, Webflow or WordPress. Clear estimate up front, 3 rounds of edits after the prototype.',
    ru: 'Дизайн, фронтенд или проект целиком - свой код, Webflow или WordPress. Понятная оценка до старта, 3 круга правок после прототипа.',
  } as L,
  tags: ['Design', 'Frontend', 'Full project', 'Webflow', 'WordPress'],
};

/** Карточка «Hire me». open: false - карточка скрыта (например, когда уже нашёл работу) */
export const hiring = {
  open: true,
  text: {
    en: 'Open to a part-time role as a UI/UX designer or frontend developer, in a team where I can design and build. Full-time on study breaks.',
    ru: 'Ищу part-time работу UI/UX дизайнером или фронтенд-разработчиком - в команде, где можно и рисовать, и верстать. На каникулах - полный день.',
  } as L,
  roles: ['UI/UX Designer', 'Frontend Developer', 'Design + Frontend'],
  rows: [
    { label: { en: 'Format', ru: 'Формат' }, value: { en: 'Remote or hybrid · Toronto, EST', ru: 'Удалённо или гибрид · Торонто, EST' } },
    { label: { en: 'Hours', ru: 'Занятость' }, value: { en: 'Part-time during studies, full-time on breaks', ru: 'Part-time во время учёбы, полный день на каникулах' } },
    { label: { en: 'Level', ru: 'Уровень' }, value: { en: 'Junior+ · 3 years in UI/UX', ru: 'Junior+ · 3 года в UI/UX' } },
    { label: { en: 'Start', ru: 'Старт' }, value: { en: 'Available now', ru: 'Могу начать сейчас' } },
  ] as { label: L; value: L }[],
};

/* ---------------- Цены и условия (блок «What I do & prices») ---------------- */
// from - крупная цена, range - вилка и обычный срок под ней
export type PriceRow = { key: string; title: L; note: L; from: string; range: L };
export const pricing = {
  hourly: '$25–35',
  rows: [
    { key: 'landing-design', title: { en: 'Landing page design', ru: 'Дизайн лендинга' }, note: { en: 'One page, desktop + mobile, in Figma', ru: 'Одна страница, десктоп + телефон, в Figma' }, from: '$200', range: { en: '$200–450 · 1–2 weeks', ru: '$200–450 · 1–2 недели' } },
    { key: 'landing', title: { en: 'Landing page, turnkey', ru: 'Лендинг под ключ' }, note: { en: 'User flow, design, code and launch', ru: 'Юзерфлоу, дизайн, вёрстка и запуск' }, from: '$500', range: { en: '$500–900 · 3–4 weeks', ru: '$500–900 · 3–4 недели' } },
    { key: 'website', title: { en: 'Website, 3–7 pages', ru: 'Сайт на 3–7 страниц' }, note: { en: 'User flows, design, frontend, backend when needed', ru: 'Юзерфлоу, дизайн, фронтенд, бэкенд если нужен' }, from: '$1,000', range: { en: '$1,000–2,200 · 5–8 weeks', ru: '$1 000–2 200 · 5–8 недель' } },
    { key: 'screens', title: { en: 'App or web service screens', ru: 'Экраны приложения или сервиса' }, note: { en: 'Per screen, in Figma, user flows included', ru: 'За экран, в Figma, юзерфлоу включены' }, from: '$35', range: { en: '$35–80 / screen · 5–8 a week', ru: '$35–80 за экран · 5–8 в неделю' } },
    { key: 'uikit', title: { en: 'UI kit / design system', ru: 'UI-кит / дизайн-система' }, note: { en: 'Colors, type, buttons, forms, variants', ru: 'Цвета, шрифты, кнопки, формы, варианты' }, from: '$350', range: { en: '$350–800 · 2–4 weeks', ru: '$350–800 · 2–4 недели' } },
    { key: 'frontend', title: { en: 'Frontend from your Figma', ru: 'Вёрстка по вашему макету' }, note: { en: 'Per page, responsive', ru: 'За страницу, адаптивно' }, from: '$100', range: { en: '$100–250 / page · ~1 week per 1–2', ru: '$100–250 за страницу · ~неделя на 1–2' } },
    { key: 'cms', title: { en: 'Webflow or WordPress', ru: 'Webflow или WordPress' }, note: { en: 'User flow and design included. New sites, or existing ones with a clear structure', ru: 'Юзерфлоу и дизайн включены. Новые сайты или готовые с понятной структурой' }, from: '$500', range: { en: '$500–1,200 · 3–5 weeks', ru: '$500–1 200 · 3–5 недель' } },
    { key: 'hourly', title: { en: 'Hourly work', ru: 'Почасовая работа' }, note: { en: 'Design or frontend, when the scope is open', ru: 'Дизайн или фронтенд, когда объём не определён' }, from: '$25–35', range: { en: 'per hour', ru: 'в час' } },
    { key: 'changes', title: { en: 'Changes and fixes', ru: 'Изменения и правки' }, note: { en: 'My work after the included revisions, or a site I’ve taken over', ru: 'Мои работы после включённых правок или сайт, который я принял' }, from: '$20', range: { en: 'per hour', ru: 'в час' } },
  ] as PriceRow[],
  /** «Не беру». title - жирное начало, note - пояснение после тире (необязательно) */
  notForMe: [
    { title: { en: 'Backend-only work', ru: 'Только бэкенд' }, note: { en: 'backend comes as part of a whole project', ru: 'бэкенд делаю в составе проекта целиком' } },
    { title: { en: 'Messy legacy sites', ru: 'Запутанные чужие сайты' }, note: { en: 'I take over other sites only with a clear structure and a design I can build on', ru: 'чужой сайт беру, только если там понятная структура и дизайн, с которым можно работать дальше' } },
    { title: { en: 'NSFW and gambling', ru: 'NSFW и азартные игры' } },
    { title: { en: 'Crypto token launches, presales and NFT mints', ru: 'Запуски токенов, пресейлы и NFT-минты' } },
    { title: { en: 'Logos and brand identity', ru: 'Логотипы и фирменный стиль' }, note: { en: 'I pick fonts and colors for the interface, but don’t create a brand from scratch', ru: 'шрифты и цвета для интерфейса подбираю, но бренд с нуля не создаю' } },
    { title: { en: 'Native iOS / Android apps', ru: 'Нативные приложения iOS / Android' } },
    { title: { en: 'Telegram bots', ru: 'Telegram-боты' } },
    { title: { en: 'SEO, ads, social media', ru: 'SEO, реклама, соцсети' } },
    { title: 'Tilda' },
  ] as { title: L; note?: L }[],
  /** Скидка на запуск: percent% первым spots клиентам. taken - сколько мест уже занято */
  launch: { percent: 30, spots: 3, taken: 0 },
  /** Три коротких карточки «How it works» */
  terms: [
    {
      title: { en: 'Payment', ru: 'Оплата' },
      items: [
        { en: '30–50% upfront, the rest by milestones', ru: '30–50% предоплата, остальное по этапам' },
        { en: 'Hosting, domain, fonts and plugins are paid by the client', ru: 'Хостинг, домен, шрифты и плагины оплачивает клиент' },
        { en: 'Source files and rights after full payment', ru: 'Исходники и права - после полной оплаты' },
      ],
    },
    {
      title: { en: 'Edits', ru: 'Правки' },
      items: [
        { en: 'Big changes are free while it’s in Figma', ru: 'Пока всё в Figma, крупные изменения бесплатны' },
        { en: 'After the prototype: 3 rounds of small and medium edits, then from $20/h', ru: 'После прототипа: 3 круга мелких и средних правок, дальше от $20/ч' },
        { en: 'My bugs are fixed free for 30 days after launch', ru: 'Свои баги чиню бесплатно 30 дней после запуска' },
      ],
    },
    {
      title: { en: 'Working together', ru: 'Как работаем' },
      items: [
        { en: 'I reply within 24 hours · Toronto, EST', ru: 'Отвечаю в течение 24 часов · Торонто, EST' },
        { en: 'Rush jobs at 2–3× the rate', ru: 'Срочные заказы - по ставке ×2–3' },
        { en: 'Every project goes into my portfolio - opting out is +20%, agreed before we start', ru: 'Каждый проект попадает в портфолио - без показа +20%, договариваемся до старта' },
      ],
    },
  ] as { title: L; items: L[] }[],
  /** Полные условия - окно «All terms» */
  allTerms: [
    {
      title: { en: 'Payment', ru: 'Оплата' },
      items: [
        { en: '30–50% upfront, the rest by milestones', ru: '30–50% предоплата, остальное по этапам' },
        { en: 'Hosting, domain, Webflow plan, paid fonts, plugins and stock photos are paid by the client', ru: 'Хостинг, домен, тариф Webflow, платные шрифты, плагины и стоковые фото оплачивает клиент' },
        { en: 'Source files and rights after full payment', ru: 'Исходники и права - после полной оплаты' },
        { en: 'Launch offer: −30% for my first 3 clients, on projects only - not on hourly work, changes or rush jobs', ru: 'Скидка на запуск: −30% первым 3 клиентам, только на проекты - не на почасовую работу, правки и срочные заказы' },
        { en: 'Returning clients: −10% from the 3rd project on, also projects only. Discounts don’t stack - the bigger one applies', ru: 'Постоянным клиентам: −10% с 3-го проекта, тоже только на проекты. Скидки не суммируются - действует бо́льшая' },
        { en: 'If my prices go up, your discount percentage stays the same. I can change or end discount offers at any time - projects we’ve already agreed on keep their price', ru: 'Если мои цены вырастут, процент вашей скидки не изменится. Скидки я могу менять или отменять в любой момент - уже согласованные проекты остаются по своей цене' },
      ],
    },
    {
      title: { en: 'Edits', ru: 'Правки' },
      items: [
        { en: 'While the design is in Figma, big changes within the agreed scope are free', ru: 'Пока дизайн в Figma, крупные изменения в рамках согласованного объёма бесплатны' },
        { en: 'After the prototype is approved: 3 rounds of small and medium edits. Big changes get a new estimate, extra rounds from $20/h', ru: 'После утверждения прототипа: 3 круга мелких и средних правок. Крупные изменения - новая оценка, дополнительные круги от $20/ч' },
        { en: 'My own bugs are fixed free for 30 days after launch. New features are a new estimate', ru: 'Свои баги чиню бесплатно 30 дней после запуска. Новые функции - новая оценка' },
      ],
    },
    {
      title: { en: 'Working together', ru: 'Как работаем' },
      items: [
        { en: 'I reply within 24 hours whenever I can · Toronto, EST (UTC−5)', ru: 'Отвечаю в течение 24 часов, когда могу · Торонто, EST (UTC−5)' },
        { en: 'Rush jobs are possible at 2–3× the usual rate', ru: 'Срочные заказы возможны по ставке ×2–3' },
        { en: 'If you go silent for 30 days, the project is paused. The deposit is kept, and picking it up again gets a new estimate', ru: 'Если вы молчите 30 дней, проект ставится на паузу. Предоплата остаётся у меня, а продолжение - по новой оценке' },
        { en: 'Other people’s sites - after a quick look at the code and design, so I can say honestly if I can build on it', ru: 'Чужие сайты - после быстрого просмотра кода и дизайна, чтобы честно сказать, смогу ли с ними работать' },
        { en: 'Web3 only with established companies, paid in USD - never in tokens', ru: 'Web3 - только с состоявшимися компаниями и оплатой в USD, не токенами' },
      ],
    },
    {
      title: { en: 'Portfolio & credit', ru: 'Портфолио и подпись' },
      items: [
        { en: 'Every project goes into my portfolio and on this site', ru: 'Каждый проект попадает в портфолио и на этот сайт' },
        { en: 'Opting out is possible for +20% to the price, agreed before the work starts', ru: 'Без показа - за +20% к цене, договариваемся до начала работы' },
        { en: 'Sites I build carry a small “Site by Roma Stirmanov” link in the footer. It can be removed for free by agreement. If it’s removed without asking, your personal discount on future projects is $20 smaller', ru: 'На сайтах, которые я делаю, в подвале есть небольшая ссылка «Site by Roma Stirmanov». Её можно убрать бесплатно по договорённости. Если убрать без спроса, персональная скидка на будущие проекты станет на $20 меньше' },
      ],
    },
  ] as { title: L; items: L[] }[],
};

/* ---------------- Подборщик «Not sure what you need?» ---------------- */
export const finder = {
  questions: [
    { key: 'design', q: { en: 'Do you have a design?', ru: 'Есть ли у вас дизайн?' }, options: [
      { v: 'figma', l: { en: 'Yes, in Figma', ru: 'Да, в Figma' } },
      { v: 'sketch', l: { en: 'Just a sketch', ru: 'Только набросок' } },
      { v: 'none', l: { en: 'No design yet', ru: 'Дизайна нет' } },
    ] },
    { key: 'need', q: { en: 'What do you need?', ru: 'Что нужно?' }, options: [
      { v: 'one', l: { en: 'One page', ru: 'Одна страница' } },
      { v: 'site', l: { en: 'Site, several pages', ru: 'Сайт на несколько страниц' } },
      { v: 'app', l: { en: 'App or web service', ru: 'Приложение или сервис' } },
    ] },
    { key: 'edit', q: { en: 'Who will update the texts?', ru: 'Кто будет обновлять тексты?' }, options: [
      { v: 'self', l: { en: 'I will', ru: 'Я сам' } },
      { v: 'dev', l: { en: 'A developer', ru: 'Разработчик' } },
    ] },
    { key: 'when', q: { en: 'How soon do you need it?', ru: 'Как быстро нужно?' }, options: [
      { v: 'flex', l: { en: 'Flexible', ru: 'Без спешки' } },
      { v: 'date', l: { en: 'By a date', ru: 'К определённой дате' } },
      { v: 'rush', l: { en: 'Rush · faster than usual · 2–3× rate', ru: 'Срочно · быстрее обычного · ставка ×2–3' } },
    ] },
  ],
  /** Первый вариант в каждом вопросе, который выбран при загрузке */
  defaults: { design: 'none', need: 'one', edit: 'self', when: 'flex' } as Record<string, string>,
  results: {
    frontend: {
      title: { en: 'Frontend from your Figma', ru: 'Вёрстка по вашему макету' },
      why: { en: 'You already have the design - I turn it into a fast, responsive site that matches it 1:1.', ru: 'Дизайн уже есть - я превращаю его в быстрый адаптивный сайт, один в один с макетом.' },
      from: '$100', range: { en: '$100–250 / page · ~1 week per 1–2 pages', ru: '$100–250 за страницу · ~неделя на 1–2 страницы' },
      includes: [{ en: 'Desktop, tablet and mobile', ru: 'Десктоп, планшет и телефон' }, { en: 'Animations and states from the design', ru: 'Анимации и состояния из макета' }, { en: 'Launch on your hosting or mine', ru: 'Запуск на вашем хостинге или моём' }],
    },
    screens: {
      title: { en: 'App or web service screens', ru: 'Экраны приложения или сервиса' },
      why: { en: 'For an app, it’s best to start with flows and screens in Figma - then any developer can build it.', ru: 'Приложение лучше начинать со сценариев и экранов в Figma - потом его соберёт любой разработчик.' },
      from: '$35', range: { en: '$35–80 / screen · 5–8 screens a week', ru: '$35–80 за экран · 5–8 экранов в неделю' },
      includes: [{ en: 'User flows and all states', ru: 'Юзерфлоу и все состояния' }, { en: 'Components your devs can reuse', ru: 'Компоненты для разработчиков' }, { en: 'Clickable prototype', ru: 'Кликабельный прототип' }],
    },
    'landing-cms': {
      title: { en: 'Landing page, turnkey on Webflow', ru: 'Лендинг под ключ на Webflow' },
      why: { en: 'I design it in Figma, build it in Webflow and launch it. You change texts and photos yourself in the Webflow Editor - no developer needed.', ru: 'Рисую в Figma, собираю в Webflow и запускаю. Тексты и фото вы меняете сами в Webflow Editor - без разработчика.' },
      from: '$500', range: { en: '$500–900 · usually 3–4 weeks', ru: '$500–900 · обычно 3–4 недели' },
      includes: [{ en: 'User flow and page structure', ru: 'Юзерфлоу и структура страницы' }, { en: 'Design for desktop and mobile', ru: 'Дизайн для десктопа и телефона' }, { en: 'Webflow build, animations, CMS if needed', ru: 'Сборка в Webflow, анимации, CMS если нужна' }, { en: '3 rounds of edits after the prototype', ru: '3 круга правок после прототипа' }],
    },
    landing: {
      title: { en: 'Landing page, turnkey', ru: 'Лендинг под ключ' },
      why: { en: 'Design and hand-written code: fast, light and easy for your developer to extend later.', ru: 'Дизайн и код вручную: быстро, легко и удобно для вашего разработчика потом.' },
      from: '$500', range: { en: '$500–900 · usually 3–4 weeks', ru: '$500–900 · обычно 3–4 недели' },
      includes: [{ en: 'User flow and page structure', ru: 'Юзерфлоу и структура страницы' }, { en: 'Design for desktop and mobile', ru: 'Дизайн для десктопа и телефона' }, { en: 'Clean code and launch', ru: 'Чистый код и запуск' }, { en: '3 rounds of edits after the prototype', ru: '3 круга правок после прототипа' }],
    },
    'site-cms': {
      title: { en: 'Website on Webflow or WordPress', ru: 'Сайт на Webflow или WordPress' },
      why: { en: 'Several pages you can edit yourself: blog, catalog or news through the CMS.', ru: 'Несколько страниц, которые вы правите сами: блог, каталог или новости через CMS.' },
      from: '$1,000', range: { en: '$1,000–2,200 · usually 5–8 weeks', ru: '$1 000–2 200 · обычно 5–8 недель' },
      includes: [{ en: 'User flows and site map', ru: 'Юзерфлоу и карта сайта' }, { en: 'Design system and all pages', ru: 'Дизайн-система и все страницы' }, { en: 'CMS set up for your content', ru: 'CMS под ваш контент' }, { en: 'A short guide on editing', ru: 'Короткая инструкция по редактированию' }],
    },
    website: {
      title: { en: 'Website, 3–7 pages', ru: 'Сайт на 3–7 страниц' },
      why: { en: 'The whole site from one person: design, frontend and backend when it needs one.', ru: 'Весь сайт от одного человека: дизайн, фронтенд и бэкенд, если он нужен.' },
      from: '$1,000', range: { en: '$1,000–2,200 · usually 5–8 weeks', ru: '$1 000–2 200 · обычно 5–8 недель' },
      includes: [{ en: 'User flows and site map', ru: 'Юзерфлоу и карта сайта' }, { en: 'Design system and all pages', ru: 'Дизайн-система и все страницы' }, { en: 'Frontend, backend if needed, launch', ru: 'Фронтенд, бэкенд если нужен, запуск' }, { en: '3 rounds of edits after the prototype', ru: '3 круга правок после прототипа' }],
    },
  } as Record<string, { title: L; why: L; from: string; range: L; includes: L[] }>,
  /** Подпись по сроку */
  when: {
    date: { en: 'Tell me the date - I’ll confirm if it fits', ru: 'Напишите дату - скажу, успеваю ли' },
    rush: { en: 'Rush: the price ×2–3, the timeline about half', ru: 'Срочно: цена ×2–3, срок примерно вдвое короче' },
  } as Record<string, L>,
};

export const projects: Project[] = [
  {
    slug: 'murkas-net',
    title: 'murkas.net',
    short: {
      en: 'My fursona site and portfolio: a Material 3 design system, a photo gallery moderated from Telegram, events, characters and fursuits.',
      ru: 'Сайт моей фурсоны и портфолио: дизайн-система на Material 3, галерея с модерацией из Telegram, ивенты, персонажи и фурсьюты.',
    },
    description: {
      en: 'A personal site for my fursona Arbyss that also hosts this portfolio. I designed it in Figma on my own Material 3 kit and built it end to end: Astro pages rendered on Cloudflare Workers, a D1 database, R2 storage and a Telegram bot that runs everything - photo moderation, events, the "Now" status and the track in the player.',
      ru: 'Личный сайт моей фурсоны Arbyss, на котором живёт и это портфолио. Я спроектировал его в Figma на своём ките Material 3 и сделал целиком сам: страницы на Astro рендерятся на Cloudflare Workers, база D1, хранилище R2 и Telegram-бот, который управляет всем - модерацией фото, ивентами, статусом «Сейчас» и треком в плеере.',
    },
    when: { en: 'Nov 2026 - now', ru: 'ноябрь 2026 - сейчас' },
    sort: '2026-11',
    year: '2026',
    roles: ['design', 'frontend', 'backend', 'full'],
    roleText: { en: 'Solo: research, design, frontend, backend, bot', ru: 'Один: исследование, дизайн, фронтенд, бэкенд, бот' },
    stackShort: 'Figma · Astro · Cloudflare · TS',
    tags: ['Figma', 'Material 3', 'Design system', 'User flows', 'Astro', 'TypeScript', 'SSR', 'Cloudflare Workers', 'D1 (SQLite)', 'R2', 'KV', 'Telegram Bot API', 'i18n RU/EN', 'Image resizing', 'Turnstile', 'Accessibility'],
    metrics: [
      { value: '7', label: { en: 'site sections', ru: 'разделов сайта' } },
      { value: '18', label: { en: 'bot commands', ru: 'команд бота' } },
      { value: '150+', label: { en: 'photos from guests', ru: 'фото от гостей' } },
      { value: '2', label: { en: 'languages, 2 themes', ru: 'языка и 2 темы' } },
    ],
    live: 'https://murkas.net',
    figma: 'https://www.figma.com/design/MpTVKIBCgo7sRQage0iN38?node-id=2-2',
    featured: true,
    mainPhotos: 4,
    photos: [
      {
        src: '/portfolio/murkas-net/home.webp',
        title: { en: 'Home', ru: 'Главная' },
        caption: {
          en: 'A bento home page: the "Hi, this is" card, a vinyl player with the track of the moment, socials, a live "Now" card with Toronto weather, the latest fursuit photos and the next event.',
          ru: 'Главная в стиле бенто: карточка «Привет, это», виниловый плеер с треком момента, соцсети, живая карточка «Сейчас» с погодой в Торонто, свежие фото в фурсьюте и ближайший ивент.',
        },
        made: 'Nov 2026',
        figma: 'https://www.figma.com/design/MpTVKIBCgo7sRQage0iN38?node-id=2-14',
      },
      {
        src: '/portfolio/murkas-net/events.webp',
        title: { en: 'Where to find me', ru: 'Где встретить' },
        caption: {
          en: 'Events by year with search and filters (cons, meets, local), a countdown to the next one and stats. Each event shows which suit I wore and the photos guests uploaded.',
          ru: 'Ивенты по годам с поиском и фильтрами (коны, миты, локальные), обратный отсчёт до ближайшего и статистика. У каждого ивента видно, в каком костюме я был, и фото, которые загрузили гости.',
        },
        made: 'Nov 2026',
        figma: 'https://www.figma.com/design/MpTVKIBCgo7sRQage0iN38?node-id=2-16',
      },
      {
        src: '/portfolio/murkas-net/photos.webp',
        title: { en: 'Photos', ru: 'Фото' },
        caption: {
          en: 'A gallery of 150+ photos with search, character and category chips, photographer and year filters, sorting and an upload tile for guests.',
          ru: 'Галерея на 150+ фото: поиск, чипы по персонажу и категории, фильтры по фотографу и году, сортировка и плитка загрузки для гостей.',
        },
        made: 'Nov 2026',
        figma: 'https://www.figma.com/design/MpTVKIBCgo7sRQage0iN38?node-id=2-17',
      },
      {
        src: '/portfolio/murkas-net/home-light.webp',
        title: { en: 'Light theme', ru: 'Светлая тема' },
        caption: {
          en: 'The same layout in the light theme. Colors come from Material 3 tokens exported from Figma, so both themes stay in sync.',
          ru: 'Та же главная в светлой теме. Цвета берутся из токенов Material 3, выгруженных из Figma, поэтому обе темы всегда совпадают.',
        },
        made: 'Nov 2026',
      },
      {
        src: '/portfolio/murkas-net/characters.webp',
        title: { en: 'Characters', ru: 'Персонажи' },
        caption: {
          en: 'Each character gets its own color theme: the watermelon manokit Arbyss in green, the red panda Murkas in warm brown.',
          ru: 'У каждого персонажа своя цветовая тема: арбузный манокит Arbyss в зелёном, красная панда Муркас в тёплом коричневом.',
        },
        made: 'Nov 2026',
      },
      {
        src: '/portfolio/murkas-net/character.webp',
        title: { en: 'Character page', ru: 'Страница персонажа' },
        caption: {
          en: 'Lore, species, pronouns and looks, a downloadable ref, a palette with copyable HEX codes and rules for artists - everything an artist needs to draw him.',
          ru: 'Описание, вид, местоимения и образы, реф для скачивания, палитра с копированием HEX и правила для художников - всё, что нужно, чтобы нарисовать персонажа.',
        },
        made: 'Nov 2026',
        figma: 'https://www.figma.com/design/MpTVKIBCgo7sRQage0iN38?node-id=2-19',
      },
      {
        src: '/portfolio/murkas-net/mobile.webp',
        title: { en: 'On a phone', ru: 'На телефоне' },
        caption: {
          en: 'The bento grid folds into one column, the top bar turns into a menu. Every screen was designed for 390 px as well.',
          ru: 'Бенто-сетка складывается в одну колонку, верхняя панель превращается в меню. Каждый экран отдельно нарисован и под 390 px.',
        },
        made: 'Nov 2026',
        figma: 'https://www.figma.com/design/MpTVKIBCgo7sRQage0iN38?node-id=2-15',
      },
      {
        src: '/portfolio/murkas-net/portfolio.webp',
        title: { en: 'This portfolio', ru: 'Это портфолио' },
        caption: {
          en: 'The portfolio lives in the same repo and on its own subdomain. The hero compares a Figma frame with the live component, and the Inspect mode works like Figma Dev Mode right on the page.',
          ru: 'Портфолио живёт в том же репозитории и на своём поддомене. В шапке сравнение фрейма из Figma с живым компонентом, а режим Inspect работает как Dev Mode в Figma прямо на странице.',
        },
        made: 'Nov 2026',
        figma: 'https://www.figma.com/design/MpTVKIBCgo7sRQage0iN38?node-id=2-21',
      },
    ],
    problem: {
      en: 'I wanted one place for my fursona: who I am, where to meet me, photos from cons and refs for artists. Most photos are taken by other people, so the site had to accept uploads from strangers safely, strip location data, and let me approve each photo from my phone - without a separate admin panel. It also had to work in two languages, load fast and cost nothing to host.',
      ru: 'Хотелось одно место для моей фурсоны: кто я, где меня встретить, фото с конов и рефы для художников. Большую часть фото снимают другие люди, поэтому сайт должен безопасно принимать загрузки от незнакомцев, вырезать геоданные и давать мне одобрять каждое фото с телефона - без отдельной админки. И всё это на двух языках, быстро и бесплатно по хостингу.',
    },
    did: [
      {
        title: { en: 'Research and flows', ru: 'Исследование и сценарии' },
        text: {
          en: 'Mapped 7 user flows in Figma: a guest uploads photos, I moderate them in Telegram, an artist draws a character, the "Now" card picks a status, and more.',
          ru: 'Расписал в Figma 7 сценариев: гость загружает фото, я модерирую их в Telegram, художник рисует персонажа, карточка «Сейчас» выбирает статус и другие.',
        },
      },
      {
        title: { en: 'Design system', ru: 'Дизайн-система' },
        text: {
          en: 'Built the Murkas M3 Kit: color tokens with light and dark modes, the Rubik type scale, 38 icons and components with states - vinyl player, event card, status chips, upload dialog, settings sheet.',
          ru: 'Собрал Murkas M3 Kit: цветовые токены со светлым и тёмным режимом, типографика на Rubik, 38 иконок и компоненты с состояниями - виниловый плеер, карточка ивента, чипы статусов, окно загрузки, шторка настроек.',
        },
      },
      {
        title: { en: 'Screens', ru: 'Экраны' },
        text: {
          en: 'Designed every page for desktop and 390 px mobile: home, events, photos, art, characters, fursuits, the photo viewer, 404 and maintenance pages.',
          ru: 'Нарисовал все страницы для десктопа и для телефона 390 px: главная, ивенты, фото, арты, персонажи, фурсьюты, просмотр фото, 404 и заглушки.',
        },
      },
      {
        title: { en: 'Frontend', ru: 'Фронтенд' },
        text: {
          en: 'Astro with SSR and vanilla TypeScript, no heavy framework. RU/EN routes, themes set before first paint, a custom cursor, sounds, a "reduce motion" setting and a gallery with filters and a lightbox.',
          ru: 'Astro с SSR и чистый TypeScript без тяжёлых фреймворков. Маршруты RU/EN, тема ставится до первой отрисовки, свой курсор, звуки, настройка «меньше анимаций» и галерея с фильтрами и окном просмотра.',
        },
      },
      {
        title: { en: 'Backend', ru: 'Бэкенд' },
        text: {
          en: 'Cloudflare Workers with D1 for events, media and people, R2 for files and KV for settings. Images are resized on the edge and cached. Uploads pass Turnstile, a per-IP daily limit, SHA-256 duplicate checks and EXIF stripping.',
          ru: 'Cloudflare Workers: D1 для ивентов, медиа и людей, R2 для файлов, KV для настроек. Картинки ресайзятся на edge и кэшируются. Загрузки проходят Turnstile, дневной лимит на IP, проверку дублей по SHA-256 и очистку EXIF.',
        },
      },
      {
        title: { en: 'Telegram bot', ru: 'Telegram-бот' },
        text: {
          en: '18 commands instead of an admin panel: approve, blur or reject uploads, add events, set the "Now" status, swap the hero photo and the vibe track, close the site for maintenance.',
          ru: '18 команд вместо админки: одобрить, заблюрить или отклонить загрузку, добавить ивент, поставить статус «Сейчас», сменить фото в шапке и трек в плеере, закрыть сайт на обслуживание.',
        },
      },
    ],
    process: {
      intro: {
        en: 'From user flows to a component library to code that matches it 1:1. The "Now" card alone has 9 priority rules: a manual status, events, sleep, con days, holidays in two countries, classes and the weather.',
        ru: 'От сценариев к библиотеке компонентов и к коду, который совпадает с ней 1:1. Только у карточки «Сейчас» 9 правил по приоритету: ручной статус, ивенты, сон, дни конов, праздники двух стран, пары и погода.',
      },
      steps: [
        { caption: { en: 'User flows: 7 scenarios', ru: 'Сценарии: 7 потоков' }, photo: '/portfolio/murkas-net/process-flow.webp', about: { en: 'Seven scenarios mapped before any screen: a guest uploads photos, I moderate them in Telegram, a guest browses the site, I set the vibe track, the "Now" card picks a status by 9 priority rules, an artist draws a character, and what changed for returning guests.', ru: 'Семь сценариев до первого экрана: гость загружает фото, я модерирую их в Telegram, гость смотрит сайт, я ставлю трек в плеер, карточка «Сейчас» выбирает статус по 9 правилам, художник рисует персонажа и что нового видит вернувшийся гость.' } },
        { caption: { en: 'Components and states', ru: 'Компоненты и состояния' }, photo: '/portfolio/murkas-net/process-components.webp', about: { en: 'Part of the Murkas M3 Kit: every state of the vinyl player, event cards and status chips, the links dialog, the settings sheet and the art-rules cards. The site code uses the same names and tokens.', ru: 'Часть Murkas M3 Kit: все состояния винилового плеера, карточки ивентов и чипы статусов, окно со ссылками, шторка настроек и карточки правил для художников. В коде сайта те же названия и токены.' } },
        { caption: { en: 'Upload dialog on the live site', ru: 'Окно загрузки на живом сайте' }, photo: '/portfolio/murkas-net/process-upload.webp', about: { en: 'The live upload dialog: drop photos or paste with Ctrl+V, pick the event, credit the photographer, add one caption or one per photo. Turnstile runs in the background, and location data is removed before anything leaves the browser.', ru: 'Живое окно загрузки: перетащить фото или вставить через Ctrl+V, выбрать ивент, указать фотографа, одну подпись на всех или каждой свою. Turnstile работает в фоне, а геоданные удаляются ещё в браузере.' } },
      ],
    },
    result: [
      { title: { en: 'Live in RU and EN', ru: 'Работает на RU и EN' }, text: { en: 'murkas.net and portfolio.murkas.net from one codebase', ru: 'murkas.net и portfolio.murkas.net из одного кода' } },
      { title: { en: 'No admin panel', ru: 'Без админки' }, text: { en: '150+ guest photos moderated straight from Telegram', ru: '150+ фото от гостей промодерированы прямо из Telegram' } },
      { title: { en: 'Edge only', ru: 'Только edge' }, text: { en: 'no server to maintain, free to host', ru: 'никакого сервера на поддержке, хостинг бесплатный' } },
    ],
  },
  {
    slug: 'unimice-id',
    title: 'UNIMICE ID',
    short: {
      en: 'Single sign-on for the UniMice Minecraft community: sign-up, sign-in, two-factor auth, service consent and an account dashboard.',
      ru: 'Единый вход для Minecraft-сообщества UniMice: регистрация, вход, двухфакторка, согласие сервиса и личный кабинет.',
    },
    description: {
      en: 'UI/UX for UNIMICE ID - one account for every UniMice service. I designed the whole auth system in Figma: 39 desktop screens, 40 mobile screens, every card state and a flow with notes for the developers who build it in Svelte. The product itself is in Russian for a Russian-speaking community - the screens here are an English version I made for this portfolio.',
      ru: 'UI/UX для UNIMICE ID - один аккаунт для всех сервисов UniMice. Я спроектировал в Figma всю систему входа: 39 экранов для десктопа, 40 для телефона, все состояния карточек и флоу с заметками для разработчиков, которые собирают его на Svelte. Сам продукт на русском, потому что сообщество русскоязычное, а здесь показана английская версия экранов, которую я сделал для портфолио.',
    },
    when: { en: 'Oct - Nov 2026', ru: 'октябрь - ноябрь 2026' },
    sort: '2026-10',
    year: '2026',
    roles: ['design'],
    roleText: { en: 'UI/UX designer, volunteer', ru: 'UI/UX-дизайнер, волонтёр' },
    stackShort: 'Figma',
    tags: ['UI/UX', 'Figma', 'SSO', 'OAuth', 'MFA / TOTP', 'User flows', 'Design system', 'Responsive', 'Dev handoff', 'Error states', 'Accessibility'],
    metrics: [
      { value: '39', label: { en: 'desktop screens', ru: 'экранов для десктопа' } },
      { value: '40', label: { en: 'mobile screens', ru: 'экранов для телефона' } },
      { value: '30+', label: { en: 'notes for developers', ru: 'заметок для фронта' } },
    ],
    figma: 'https://www.figma.com/design/MpTVKIBCgo7sRQage0iN38?node-id=0-1',
    featured: true,
    mainPhotos: 4,
    photos: [
      {
        src: '/portfolio/unimice-id/consent.webp',
        title: { en: 'Service consent', ru: 'Согласие сервиса' },
        caption: {
          en: 'The key screen of SSO: a service asks for access. The service name, logo and domain always show, the user sees exactly what data is shared and can switch account. "Allow" and "Deny" are the same width so neither is a trap.',
          ru: 'Главный экран SSO: сервис просит доступ. Название, логотип и домен сервиса видны всегда, пользователь видит, какие данные передаются, и может сменить аккаунт. «Allow» и «Deny» одной ширины, чтобы ни одна не была ловушкой.',
        },
        made: 'Nov 2026',
        figma: 'https://www.figma.com/design/MpTVKIBCgo7sRQage0iN38?node-id=1-2',
      },
      {
        src: '/portfolio/unimice-id/login.webp',
        title: { en: 'Sign in', ru: 'Вход' },
        caption: {
          en: 'A glass card over a Minecraft-style solar system: the sun, planets and the Earth as blocks. The planets slowly sway, the Earth sits under the card and blurs through the glass.',
          ru: 'Стеклянная карточка поверх солнечной системы в стиле Minecraft: солнце, планеты и Земля из блоков. Планеты медленно покачиваются, а Земля лежит под карточкой и размывается стеклом.',
        },
        made: 'Oct 2026',
        figma: 'https://www.figma.com/design/MpTVKIBCgo7sRQage0iN38?node-id=2-3',
      },
      {
        src: '/portfolio/unimice-id/register.webp',
        title: { en: 'Sign up while typing', ru: 'Регистрация при вводе' },
        caption: {
          en: 'A 4-step password strength bar with a live checklist, a tooltip with Minecraft nickname rules, and the button stays off until the terms are accepted.',
          ru: 'Индикатор сложности пароля из 4 сегментов с живым чек-листом, тултип с правилами ника Minecraft, а кнопка неактивна, пока не приняты условия.',
        },
        made: 'Oct 2026',
        figma: 'https://www.figma.com/design/MpTVKIBCgo7sRQage0iN38?node-id=2-4',
      },
      {
        src: '/portfolio/unimice-id/mobile.webp',
        title: { en: 'On a phone', ru: 'На телефоне' },
        caption: {
          en: 'Sign in, consent and the dashboard at 390 px. On mobile the card becomes a bottom sheet over the scene, so the brand mood stays and the form is in thumb reach.',
          ru: 'Вход, согласие и кабинет на 390 px. На телефоне карточка становится нижним листом поверх сцены: атмосфера бренда остаётся, а форма под большим пальцем.',
        },
        made: 'Nov 2026',
        figma: 'https://www.figma.com/design/MpTVKIBCgo7sRQage0iN38?node-id=2-8',
      },
      {
        src: '/portfolio/unimice-id/security.webp',
        title: { en: 'Dashboard: security', ru: 'Кабинет: безопасность' },
        caption: {
          en: 'Password, email codes, authenticator app, backup codes and active sessions in one list with status on the right. Each row opens its own page instead of a modal, so every step has a link and works with the back button.',
          ru: 'Пароль, коды на почту, приложение-аутентификатор, резервные коды и активные сеансы одним списком со статусом справа. Каждая строка открывает свою страницу вместо модалки, поэтому у каждого шага есть ссылка и работает кнопка «Назад».',
        },
        made: 'Nov 2026',
        figma: 'https://www.figma.com/design/MpTVKIBCgo7sRQage0iN38?node-id=2-5',
      },
      {
        src: '/portfolio/unimice-id/totp.webp',
        title: { en: 'Authenticator setup', ru: 'Настройка аутентификатора' },
        caption: {
          en: 'Two clear steps: scan the QR code or copy the key, then enter the 6-digit code. On a phone the QR turns into an "Open in app" button. After that the user must save and check backup codes before leaving.',
          ru: 'Два понятных шага: отсканировать QR или скопировать ключ, потом ввести 6-значный код. На телефоне вместо QR кнопка «Открыть в приложении». Дальше нужно сохранить и проверить резервные коды, только потом можно уйти с экрана.',
        },
        made: 'Nov 2026',
        figma: 'https://www.figma.com/design/MpTVKIBCgo7sRQage0iN38?node-id=2-6',
      },
      {
        src: '/portfolio/unimice-id/sessions.webp',
        title: { en: 'Active sessions', ru: 'Активные сеансы' },
        caption: {
          en: 'Browser, device, city and last activity. The current device is marked and can not be ended, others ask for confirmation right in the row.',
          ru: 'Браузер, устройство, город и время активности. Текущее устройство отмечено и не завершается, остальные просят подтверждение прямо в строке.',
        },
        made: 'Nov 2026',
        figma: 'https://www.figma.com/design/MpTVKIBCgo7sRQage0iN38?node-id=2-7',
      },
    ],
    problem: {
      en: 'UniMice is a non-commercial Minecraft community with several services, and each one had its own login. The team asked for one account for all of them: a single sign-on that any service can plug into, with two-factor auth, account recovery and a place to manage linked Discord and Microsoft accounts. Most players are not developers, so security had to feel simple, not scary.',
      ru: 'UniMice - некоммерческое Minecraft-сообщество с несколькими сервисами, и в каждом был свой вход. Команда попросила один аккаунт на всё: единый вход, который может подключить любой сервис, с двухфакторкой, восстановлением доступа и местом, где управлять привязками Discord и Microsoft. Большинство игроков не разработчики, поэтому безопасность должна ощущаться простой, а не страшной.',
    },
    did: [
      {
        title: { en: 'User flows', ru: 'Сценарии' },
        text: {
          en: 'Mapped the whole path from "Sign in with UNIMICE ID" on a third-party service: already signed in or not, sign-up with an email code, sign-in with optional MFA, password recovery, consent with allow and deny, and the dashboard.',
          ru: 'Расписал весь путь от кнопки «Войти через UNIMICE ID» на стороннем сервисе: залогинен или нет, регистрация с кодом на почту, вход с MFA, восстановление пароля, согласие с разрешением и отказом и личный кабинет.',
        },
      },
      {
        title: { en: 'Screens for desktop and phone', ru: 'Экраны для десктопа и телефона' },
        text: {
          en: '39 desktop and 40 mobile screens: sign-up, sign-in, email and TOTP two-factor, backup codes, recovery, account chooser, consent, redirect, dashboard, linked accounts, connected services, sessions and account deletion.',
          ru: '39 экранов для десктопа и 40 для телефона: регистрация, вход, двухфакторка по почте и TOTP, резервные коды, восстановление, выбор аккаунта, согласие, редирект, кабинет, привязки, подключённые сервисы, сеансы и удаление аккаунта.',
        },
      },
      {
        title: { en: 'Every state', ru: 'Все состояния' },
        text: {
          en: 'Each card has default, typing, warning, error and success states, plus edge cases: an expired code, a login locked for 15 minutes after 5 attempts, no network, a server error and an expired session.',
          ru: 'У каждой карточки есть обычное состояние, ввод, предупреждение, ошибка и успех, плюс крайние случаи: истёкший код, блокировка входа на 15 минут после 5 попыток, нет сети, ошибка сервера и истёкшая сессия.',
        },
      },
      {
        title: { en: 'Handoff for developers', ru: 'Передача в разработку' },
        text: {
          en: 'A card flow with 30+ notes for the frontend: validation timing, browser autofill, code inputs that move focus and accept paste, one-time-code on phones, plus a page of animation rules with reduced-motion and keyboard support.',
          ru: 'Флоу карточек с 30+ заметками для фронта: когда валидировать, автозаполнение браузера, ячейки кода с переходом фокуса и вставкой, one-time-code на телефоне, и отдельная страница правил анимаций с поддержкой уменьшения движения и клавиатуры.',
        },
      },
      {
        title: { en: 'Visual style', ru: 'Визуальный стиль' },
        text: {
          en: 'A dark space scene with block planets that ties the service to Minecraft, glass cards, the Exo 2 font and one orange accent for the main action on every screen.',
          ru: 'Тёмная космическая сцена с планетами из блоков, которая связывает сервис с Minecraft, стеклянные карточки, шрифт Exo 2 и один оранжевый акцент для главного действия на каждом экране.',
        },
      },
    ],
    process: {
      intro: {
        en: 'First the logic, then the cards, then the full screens. The card flow became the single source of truth for the team: every screen, every arrow and a note for the frontend under each card.',
        ru: 'Сначала логика, потом карточки, потом полные экраны. Флоу карточек стал для команды единым источником правды: каждый экран, каждая стрелка и заметка для фронта под каждой карточкой.',
      },
      steps: [
        { caption: { en: 'User flow', ru: 'Сценарии' }, photo: '/portfolio/unimice-id/process-flow.webp', about: { en: 'The whole path from "Sign in with UNIMICE ID" on a third-party service: signed in or not, sign-up with an email code, sign-in with optional MFA, password reset, consent with allow and deny, and everything in the account dashboard.', ru: 'Весь путь от кнопки «Войти через UNIMICE ID» на стороннем сервисе: залогинен или нет, регистрация с кодом на почту, вход с MFA, восстановление пароля, согласие с разрешением и отказом и всё, что есть в кабинете.' } },
        { caption: { en: 'Sign-up card: all states', ru: 'Карточка регистрации: все состояния' }, photo: '/portfolio/unimice-id/process-states.webp', about: { en: 'One card, every state: empty, terms not accepted, typing with the strength meter, errors with messages, warning, success, then the email code and a wrong code.', ru: 'Одна карточка во всех состояниях: пустая, без согласия с условиями, ввод с индикатором сложности, ошибки с текстами, предупреждение, успех, потом код на почту и неверный код.' } },
        { caption: { en: 'Card flow with dev notes', ru: 'Флоу карточек с заметками' }, photo: '/portfolio/unimice-id/process-cards.webp', about: { en: 'The handoff file: every card connected by arrows, a note for the frontend under each one, a page of animation and accessibility rules, and a separate row of states and errors.', ru: 'Файл для передачи в разработку: все карточки связаны стрелками, под каждой заметка для фронта, отдельная страница правил анимаций и доступности и ряд состояний и ошибок.' } },
      ],
    },
    result: [
      { title: { en: 'Done', ru: 'Готово' }, text: { en: 'the full design was handed to the team in November 2026', ru: 'весь макет передан команде в ноябре 2026' } },
      { title: { en: 'One account', ru: 'Один аккаунт' }, text: { en: 'for every UniMice service, with 2FA and linked Discord and Microsoft', ru: 'для всех сервисов UniMice, с 2FA и привязкой Discord и Microsoft' } },
      { title: { en: 'Ready to build', ru: 'Готово к вёрстке' }, text: { en: 'every state and edge case is drawn and described', ru: 'все состояния и крайние случаи нарисованы и описаны' } },
    ],
  },
  {
    slug: 'telegram-ai-bot',
    title: 'Telegram AI bot',
    short: { en: 'Replies to my Telegram Business chats in my own style.', ru: 'Отвечает в моих чатах Telegram Business в моём стиле.' },
    description: {
      en: 'An auto-reply bot for Telegram Business: it answers my chats in my own style while I’m busy.',
      ru: 'Бот-автоответчик для Telegram Business: отвечает в моих чатах в моём стиле, пока я занят.',
    },
    when: '2026',
    sort: '2026-10',
    year: '2026',
    roles: ['dev'],
    roleText: { en: 'Solo: development', ru: 'Один: разработка' },
    stackShort: 'Python · DeepSeek',
    tags: ['Python', 'DeepSeek', 'Telegram API'],
    live: 'https://t.me/murkasanswerbot',
    featured: true,
    photos: [{}, {}],
    problem: {
      en: 'People write to me when I can’t answer. I wanted replies that sound like me, not like a generic bot.',
      ru: 'Мне пишут, когда я не могу ответить. Хотелось, чтобы ответы звучали как я, а не как обычный бот.',
    },
  },
  {
    slug: 'protogen-helmet',
    title: 'Protogen helmet',
    short: { en: 'LED face for a friend’s fursuit, with switchable expressions.', ru: 'LED-лицо для фурсьюта друга с переключаемыми эмоциями.' },
    description: {
      en: 'An LED face for a friend’s protogen fursuit on ESP32: switchable expressions and custom firmware.',
      ru: 'LED-лицо для фурсьюта-протогена друга на ESP32: переключаемые эмоции и своя прошивка.',
    },
    when: '2026',
    sort: '2026-10',
    year: '2026',
    roles: ['hardware'],
    roleText: { en: 'Hardware & firmware', ru: 'Железо и прошивка' },
    stackShort: 'ESP32 · C++',
    tags: ['ESP32', 'C++', 'PlatformIO', 'ProtoESP'],
    featured: true,
    photos: [{}, {}],
  },
];
