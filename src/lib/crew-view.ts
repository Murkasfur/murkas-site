// Секретная страница «Вне дома» (/crew): экипаж Murkas Air, друзья из Telegram-сообщества.
// Типы, посты на самолёте, проверка данных и разметка карточки. Без cloudflare:workers,
// поэтому файл подключают и сервер (Astro + API), и скрипт в браузере.

export type CrewLang = 'ru' | 'en';

export type CrewMember = {
  id: string;
  name: string;
  /** Пост на самолёте (ключ POSTS). Пусто = только в списке экипажа */
  post?: string;
  role: string;
  roleEn?: string;
  about?: string;
  aboutEn?: string;
  /** Код базы, 3 буквы: YYZ, MOW */
  base?: string;
  city?: string;
  skills: string[];
  /** Следующий рейс (кон): «DraCon V» */
  next?: string;
  /** Ссылка на имени: https://... */
  link?: string;
  /** Картинка: /img/crew/... или https://... */
  img: string;
  /** Высокий: вытянутая аватарка, ростомер и тряска страницы */
  tall?: boolean;
};

/** Посты экипажа на фото самолёта (нос вверх): x, y в % от картинки. side: где табличка */
export const POSTS: Record<string, { x: number; y: number; side: 'l' | 'r' | 'c' | 'cl' | 'cr'; ru: string; en: string }> = {
  CPT: { x: 47.4, y: 6, side: 'cl', ru: 'Кабина, левое кресло', en: 'Flight deck, left seat' },
  FO: { x: 53.2, y: 6, side: 'cr', ru: 'Кабина, правое кресло', en: 'Flight deck, right seat' },
  PUR: { x: 50.3, y: 13, side: 'c', ru: 'Передняя кухня', en: 'Forward galley' },
  L1: { x: 44.4, y: 18, side: 'l', ru: 'Дверь L1', en: 'Door L1' },
  R1: { x: 56.2, y: 18, side: 'r', ru: 'Дверь R1', en: 'Door R1' },
  OWL1: { x: 44.4, y: 44.5, side: 'l', ru: 'Выход над крылом, слева', en: 'Overwing exit, left' },
  OWR1: { x: 56.2, y: 44.5, side: 'r', ru: 'Выход над крылом, справа', en: 'Overwing exit, right' },
  OWL2: { x: 44.4, y: 50.5, side: 'l', ru: 'Второй выход над крылом, слева', en: 'Second overwing exit, left' },
  OWR2: { x: 56.2, y: 50.5, side: 'r', ru: 'Второй выход над крылом, справа', en: 'Second overwing exit, right' },
  L4: { x: 45.4, y: 80, side: 'l', ru: 'Дверь L4', en: 'Door L4' },
  R4: { x: 55.3, y: 80, side: 'r', ru: 'Дверь R4', en: 'Door R4' },
  GLY: { x: 50.3, y: 86.5, side: 'c', ru: 'Задняя кухня', en: 'Aft galley' },
};
/** Короткий код на табличке у аватарки */
export const postTag = (p: string) => (p.startsWith('OW') ? 'OW' : p);

export const MAX_CREW = 60;

export const CREW_TEXT = {
  ru: { post: 'Пост', noPost: 'Без поста', base: 'База', skills: 'Допуски · Skills', next: 'След. рейс', tall: 'ВЫСОКИЙ', tallBig: 'ВЫСОКИЙ.<br>ВОТ ПРЯМ ВЫСОКИЙ.', tallText: 'Поэтому его пост у выхода над крылом: там хоть можно выпрямиться. Остальным просьба пригибаться в дверях вместе с ним.', mind: 'MIND YOUR HEAD · ОСТОРОЖНО, ВЫСОКИЙ', edit: 'Изменить', del: 'Списать на землю' },
  en: { post: 'Post', noPost: 'No post', base: 'Base', skills: 'Skills', next: 'Next flight', tall: 'TALL', tallBig: 'TALL.<br>REALLY, REALLY TALL.', tallText: 'That is why his post is at the overwing exit: at least he can stand up straight there. Everyone else, please duck in the doorways with him.', mind: 'MIND YOUR HEAD', edit: 'Edit', del: 'Ground them' },
} as const;

// ---------- Проверка ----------
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function cleanUrl(v: unknown, allowPath: boolean): string {
  const s = str(v, 400);
  if (!s) return '';
  if (allowPath && /^\/img\/[\w\-./]+$/.test(s)) return s;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' ? u.href : '';
  } catch {
    return '';
  }
}

export function cleanMember(raw: unknown): CrewMember | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id, 40).toLowerCase();
  const name = str(r.name, 40);
  if ((id && !/^[a-z0-9-]+$/.test(id)) || !name) return null;
  const skillsRaw = Array.isArray(r.skills) ? r.skills : typeof r.skills === 'string' ? r.skills.split(',') : [];
  const m: CrewMember = {
    id,
    name,
    role: str(r.role, 80),
    skills: skillsRaw.map((x) => str(x, 30)).filter(Boolean).slice(0, 8),
    img: cleanUrl(r.img, true) || '/img/crew/guest.webp',
  };
  const post = str(r.post, 6).toUpperCase();
  if (post && POSTS[post]) m.post = post;
  for (const [k, max] of [['roleEn', 80], ['about', 400], ['aboutEn', 400], ['city', 40], ['next', 40]] as const) {
    const v = str(r[k], max);
    if (v) m[k] = v;
  }
  const base = str(r.base, 3).toUpperCase();
  if (/^[A-Z]{3}$/.test(base)) m.base = base;
  const link = cleanUrl(r.link, false);
  if (link) m.link = link;
  if (r.tall === true || r.tall === 'on' || r.tall === 'true') m.tall = true;
  return m;
}

/** Чистит весь список: без повторов id и без двух человек на одном посту */
export function cleanCrew(raw: unknown): CrewMember[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set<string>();
  const posts = new Set<string>();
  const out: CrewMember[] = [];
  for (const r of raw) {
    const m = cleanMember(r);
    if (!m || !m.id || ids.has(m.id)) continue;
    ids.add(m.id);
    if (m.post) {
      if (posts.has(m.post)) delete m.post;
      else posts.add(m.post);
    }
    out.push(m);
    if (out.length >= MAX_CREW) break;
  }
  return out;
}

// ---------- Разметка ----------
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ARROW = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 6v2h8.59L5 17.59 6.41 19 16 9.41V18h2V6z"/></svg>';

/** Аватарки на самолёте */
export function stationsHtml(crew: CrewMember[], selId: string): string {
  return crew
    .filter((m) => m.post)
    .map((m, i) => {
      const p = POSTS[m.post!];
      const cls = ['cr-st', `cr-st--${p.side}`, m.tall ? 'is-tall' : '', m.id === selId ? 'is-on' : ''].filter(Boolean).join(' ');
      return `<button type="button" class="${cls}" style="left:${p.x}%;top:${p.y}%;--d:${(-i * 0.6).toFixed(1)}s" data-id="${esc(m.id)}" aria-label="${esc(postTag(m.post!))}: ${esc(m.name)}" aria-pressed="${m.id === selId}"><span class="cr-st__float"><img src="${esc(m.img)}" alt="" loading="lazy" decoding="async"></span><span class="cr-st__tag">${esc(postTag(m.post!))}</span></button>`;
    })
    .join('');
}

/** Карточка выбранного члена экипажа */
export function cardHtml(m: CrewMember | undefined, lang: CrewLang, editing: boolean): string {
  if (!m) return '';
  const T = CREW_TEXT[lang];
  const role = lang === 'en' && m.roleEn ? m.roleEn : m.role;
  const about = lang === 'en' && m.aboutEn ? m.aboutEn : m.about;
  const post = m.post ? POSTS[m.post][lang] : T.noPost;
  const name = m.link
    ? `<a class="cr-card__name" href="${esc(m.link)}" target="_blank" rel="noopener">${esc(m.name)}${ARROW}</a>`
    : `<span class="cr-card__name">${esc(m.name)}</span>`;
  const chips = m.skills.map((s) => `<span class="cr-chip">${esc(s)}</span>`).join('');
  const tall = m.tall
    ? `<div class="cr-tall">
        <div class="cr-tall__ruler" aria-hidden="true"><span>◀</span></div>
        <div class="cr-tall__body">
          <div class="cr-tape" aria-hidden="true"></div>
          <div class="cr-tall__big">${T.tallBig}</div>
          <p>${T.tallText}</p>
          <div class="cr-tall__sign">${T.mind}</div>
        </div>
      </div>`
    : '';
  const actions = editing
    ? `<div class="cr-card__actions"><button type="button" class="md-btn md-btn--outlined" data-act="edit" data-id="${esc(m.id)}">${T.edit}</button><button type="button" class="md-btn md-btn--text cr-del" data-act="del" data-id="${esc(m.id)}">${T.del}</button></div>`
    : '';
  return `<div class="cr-card__photo${m.tall ? ' is-tall' : ''}"><img src="${esc(m.img)}" alt="${esc(m.name)}"></div>
  <div class="cr-card__info">
    <div class="cr-card__meta">
      <span class="cr-pill cr-pill--dark">${esc(post.toUpperCase())}</span>
      ${m.base ? `<span class="cr-pill">${T.base.toUpperCase()} ${esc(m.base)}</span>` : ''}
      ${m.city ? `<span class="cr-card__city">${esc(m.city)}</span>` : ''}
    </div>
    <h2 class="cr-card__h">${name}</h2>
    ${role ? `<div class="cr-card__role">${esc(role)}</div>` : ''}
    ${about ? `<p class="cr-card__about">${esc(about)}</p>` : ''}
    ${chips ? `<div class="cr-lbl">${T.skills}</div><div class="cr-chips">${chips}</div>` : ''}
    ${m.next ? `<div class="cr-card__next">${T.next.toUpperCase()}: ${esc(m.next)}</div>` : ''}
    ${actions}
  </div>
  ${tall}`;
}

/** Кнопки списка экипажа */
export function manifestHtml(crew: CrewMember[], selId: string): string {
  return crew
    .map((m) => `<button type="button" class="cr-man${m.id === selId ? ' is-on' : ''}" data-id="${esc(m.id)}" aria-pressed="${m.id === selId}"><img src="${esc(m.img)}" alt="" loading="lazy"><span class="cr-man__post">${m.post ? esc(postTag(m.post)) : '-'}</span>${esc(m.name)}</button>`)
    .join('');
}
