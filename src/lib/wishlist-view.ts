// Страница «Хочу в будущем» (/wishlist): типы, проверка данных и разметка одного чемодана.
// Без cloudflare:workers, поэтому файл подключают и сервер (Astro + API), и скрипт в браузере.

export type WishKind = 'dream' | 'plan';
export type WishStatus = 'idea' | 'save' | 'work' | 'done';
export type WishLang = 'ru' | 'en';

export type WishItem = {
  id: string;
  /** Код «аэропорта», 3 символа: IKA, YYZ */
  code: string;
  title: string;
  desc: string;
  /** Перевод для /wishlist, если пусто - показываем русский */
  titleEn?: string;
  descEn?: string;
  /** dream = может и не сбудется, plan = точно будет */
  kind: WishKind;
  st: WishStatus;
  /** Когда: «2027», «ВСЮ ЖИЗНЬ» */
  when: string;
  whenEn?: string;
  /** https://... или путь сайта без языка: /ikea */
  link?: string;
  linkLabel?: string;
  /** Цвет чемодана из COLORS */
  color: string;
};

export const KINDS: WishKind[] = ['dream', 'plan'];
export const STATUSES: WishStatus[] = ['idea', 'save', 'work', 'done'];
export const COLORS = [
  '#e0244c', '#7d0024', '#d52b1e', '#c4562a', '#e8a31c', '#f2c200', '#b6e35a',
  '#3a6b35', '#2f6f8f', '#1f2a44', '#5b3f41', '#1b1c1a', '#e7e5e1',
];
export const MAX_ITEMS = 100;

export const STATUS_STYLE: Record<WishStatus, { bg: string; fg: string }> = {
  idea: { bg: '#5b5048', fg: '#fbf7ef' },
  save: { bg: '#f2c200', fg: '#3a2e00' },
  work: { bg: '#e0244c', fg: '#ffffff' },
  done: { bg: '#b6e35a', fg: '#2e4000' },
};

export const WISH_TEXT = {
  ru: {
    kinds: { dream: 'ХРУПКОЕ · МЕЧТА', plan: 'PRIORITY · ПЛАН' },
    st: { idea: 'ПОКА ИДЕЯ', save: 'КОПЛЮ', work: 'В ПРОЦЕССЕ', done: 'ПРИБЫЛО' },
    stamp: 'ПРИБЫЛО ✓',
    open: 'Открыть',
    edit: 'Изменить',
    del: 'Удалить',
    add: 'Положить на ленту',
  },
  en: {
    kinds: { dream: 'FRAGILE · DREAM', plan: 'PRIORITY · PLAN' },
    st: { idea: 'JUST AN IDEA', save: 'SAVING UP', work: 'IN PROGRESS', done: 'ARRIVED' },
    stamp: 'ARRIVED ✓',
    open: 'Open',
    edit: 'Edit',
    del: 'Delete',
    add: 'Put on the belt',
  },
} as const;

// ---------- Проверка ----------
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function cleanLink(v: unknown): string {
  const s = str(v, 300);
  if (!s) return '';
  if (s.startsWith('/') && !s.startsWith('//')) return /^\/[\w\-./#?=&%]*$/.test(s) ? s : '';
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '';
  } catch {
    return '';
  }
}

/** null = мусор, такой чемодан не сохраняем */
export function cleanItem(raw: unknown): WishItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id, 40).toLowerCase();
  const code = str(r.code, 3).toUpperCase();
  const title = str(r.title, 80);
  const kind = r.kind as WishKind;
  const st = r.st as WishStatus;
  if (id && !/^[a-z0-9-]+$/.test(id)) return null;
  if (!/^[A-Z0-9]{3}$/.test(code) || !title || !KINDS.includes(kind) || !STATUSES.includes(st)) return null;
  const item: WishItem = {
    id,
    code,
    title,
    desc: str(r.desc, 400),
    kind,
    st,
    when: str(r.when, 20),
    color: COLORS.includes(str(r.color, 7).toLowerCase()) ? str(r.color, 7).toLowerCase() : COLORS[0],
  };
  const titleEn = str(r.titleEn, 80);
  const descEn = str(r.descEn, 400);
  const whenEn = str(r.whenEn, 20);
  const link = cleanLink(r.link);
  const linkLabel = str(r.linkLabel, 24);
  if (titleEn) item.titleEn = titleEn;
  if (descEn) item.descEn = descEn;
  if (whenEn) item.whenEn = whenEn;
  if (link) item.link = link;
  if (link && linkLabel) item.linkLabel = linkLabel;
  return item;
}

export function cleanItems(raw: unknown): WishItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: WishItem[] = [];
  for (const r of raw) {
    const it = cleanItem(r);
    if (!it || !it.id || seen.has(it.id)) continue;
    seen.add(it.id);
    out.push(it);
    if (out.length >= MAX_ITEMS) break;
  }
  return out;
}

/** На ленте сначала то, что ещё в пути, а прибывшее в конце */
export const beltOrder = (items: WishItem[]) => [...items.filter((x) => x.st !== 'done'), ...items.filter((x) => x.st === 'done')];

// ---------- Разметка ----------
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function hash(seed: string) {
  let s = 0;
  for (const ch of seed) s = (Math.imul(s, 31) + ch.charCodeAt(0)) >>> 0;
  return s;
}

function barcode(seed: string) {
  let s = hash(seed);
  let x = 0;
  let rects = '';
  while (x < 236) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    const w = 1 + (s % 3);
    rects += `<rect x="${x}" width="${w}" height="28"/>`;
    x += w + 1 + ((s >>> 8) % 3);
  }
  return `<svg class="wl-tag__bars" viewBox="0 0 240 28" preserveAspectRatio="none" aria-hidden="true">${rects}</svg>`;
}

const ICONS = {
  dream: 'M7 18a4 4 0 0 1-.6-8A5.5 5.5 0 0 1 17 8.5a4.5 4.5 0 0 1 .5 9.5z',
  plan: 'M5 12l5 5L20 7',
  edit: 'M4 20h4L19 9l-4-4L4 16z',
};

function href(link: string, lang: WishLang) {
  if (link.startsWith('/') && lang === 'ru' && !link.startsWith('/ru/')) return `/ru${link === '/' ? '' : link}`;
  return link;
}

export function bagHtml(it: WishItem, i: number, lang: WishLang, editing: boolean): string {
  const T = WISH_TEXT[lang];
  const title = lang === 'en' && it.titleEn ? it.titleEn : it.title;
  const desc = lang === 'en' && it.descEn ? it.descEn : it.desc;
  const when = lang === 'en' && it.whenEn ? it.whenEn : it.when;
  const st = STATUS_STYLE[it.st];
  const bagNo = String(hash(it.id) % 1000000).padStart(6, '0');
  let link = '';
  if (it.link) {
    const ext = /^https?:/.test(it.link);
    const label = it.linkLabel || (ext ? new URL(it.link).hostname.replace(/^www\./, '') : T.open);
    link = `<a class="wl-tag__link" href="${esc(href(it.link, lang))}"${ext ? ' target="_blank" rel="noopener"' : ''}>${esc(label)} ↗</a>`;
  }
  const actions = editing
    ? `<div class="wl-tag__actions">
        <button type="button" class="wl-mini" data-act="edit" data-id="${esc(it.id)}" aria-label="${T.edit}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="${ICONS.edit}"/></svg></button>
        <button type="button" class="wl-mini wl-mini--del" data-act="del" data-id="${esc(it.id)}" aria-label="${T.del}">×</button>
      </div>`
    : '';
  return `<article class="wl-bag" style="--bag:${it.color};animation-delay:${(-i * 0.47).toFixed(2)}s">
  <div class="wl-bag__handle" aria-hidden="true"></div>
  <div class="wl-bag__shell">
    <span class="wl-stk wl-stk--${it.kind}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[it.kind]}"/></svg>${T.kinds[it.kind]}</span>
    <div class="wl-tag wl-tag--${it.kind}">
      <div class="wl-tag__hole" aria-hidden="true"></div>
      <div class="wl-tag__status" style="background:${st.bg};color:${st.fg}"><span>${T.st[it.st]}</span><span>${esc(when.toUpperCase())}</span></div>
      <div class="wl-tag__code">${esc(it.code)}</div>
      <h3 class="wl-tag__title">${esc(title)}</h3>
      ${desc ? `<p class="wl-tag__desc">${esc(desc)}</p>` : ''}
      <div class="wl-tag__foot">
        <div><div class="wl-lbl">MRK → ${esc(it.code)}</div><div class="wl-tag__no">BAG ${bagNo}</div></div>
        ${link}
      </div>
      ${barcode(it.id)}
      ${it.st === 'done' ? `<span class="wl-stamp" aria-hidden="true">${T.stamp}</span>` : ''}
      ${actions}
    </div>
  </div>
  <div class="wl-bag__wheels" aria-hidden="true"><i></i><i></i></div>
</article>`;
}

export function beltHtml(items: WishItem[], lang: WishLang, editing: boolean): string {
  const bags = beltOrder(items).map((it, i) => bagHtml(it, i, lang, editing)).join('');
  const add = editing
    ? `<button type="button" class="wl-add" data-act="add"><span aria-hidden="true">+</span>${WISH_TEXT[lang].add}</button>`
    : '';
  return bags + add;
}
