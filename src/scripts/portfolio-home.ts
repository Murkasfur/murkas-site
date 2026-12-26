// Главная портфолио: разрез между фото и кодом, укусы, арбуз из символов,
// ленты проектов и карточки цен. Символы справа - это текст этого самого файла.
import self from './portfolio-home.ts?raw';
import grid from '../data/melon-grid.json';

const $ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => root.querySelector<T>(s)!;
const $$ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => Array.from(root.querySelectorAll<T>(s));
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const still = document.documentElement.dataset.motion === 'reduce';
const canHover = matchMedia('(hover: hover)').matches;
const dpr = () => Math.min(2, devicePixelRatio || 1);
const MELON = '/portfolio/home/melon.webp';
const FAR = { x: -1e4, y: -1e4 };
type Point = { x: number; y: number };

const melon = new Image();

/* ---------------- Фото арбуза, от которого можно откусить ---------------- */
type Bite = { u: number; v: number; s: number; a: number; t: number };
class Photo {
  c: CanvasRenderingContext2D;
  bites: Bite[] = [];
  dirty = true;
  w = 0; h = 0; cx = 0; cy = 0; r = 1; k = 1;
  /** радиус укуса в пикселях; 0 - доля от арбуза */
  biteSize = 0;
  constructor(public cv: HTMLCanvasElement) {
    this.c = cv.getContext('2d')!;
  }
  place(w: number, h: number, cx: number, cy: number, r: number) {
    const k = dpr();
    this.cv.width = w * k;
    this.cv.height = h * k;
    Object.assign(this, { w, h, cx, cy, r, k, dirty: true });
  }
  /** Точка на мякоти, где ещё есть что кусать */
  hit({ x, y }: Point) {
    const u = (x - this.cx) / this.r;
    const v = (y - this.cy) / this.r;
    const eaten = this.bites.some((b) => Math.hypot(u - b.u, v - b.v) < b.s * 0.8);
    return Math.hypot(u, v) < 1.02 && !eaten ? { u, v } : null;
  }
  bite(p: { u: number; v: number }, t: number) {
    this.bites.push({ ...p, s: this.biteSize ? this.biteSize / this.r : 0.15, a: Math.random() * 6, t });
    this.dirty = true;
  }
  draw(t: number) {
    const before = this.bites.length;
    this.bites = this.bites.filter((b) => t - b.t < 9000);
    if (!this.dirty && !before) return;
    if (!melon.complete || !melon.naturalWidth) return;
    this.dirty = false;
    const { c, r } = this;
    c.setTransform(this.k, 0, 0, this.k, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
    c.save();
    c.translate(this.cx, this.cy);
    c.drawImage(melon, -r, -r, 2 * r, 2 * r);
    // сначала светлый край укуса, потом сама дырка
    for (const edge of [true, false]) {
      c.globalCompositeOperation = edge ? 'source-atop' : 'destination-out';
      c.fillStyle = edge ? '#ff9aa2' : '#000';
      for (const b of this.bites) {
        const age = t - b.t;
        const grow = age < 140 ? Math.max(0, age) / 140 : age > 8000 ? 1 - (age - 8000) / 1000 : 1;
        const s = b.s * r * grow * (edge ? 1.09 : 1);
        c.beginPath();
        c.arc(b.u * r, b.v * r, s * 0.86, 0, 7);
        for (let i = 0; i < 11; i++) {
          const a = b.a + i * 0.571;
          c.moveTo(b.u * r, b.v * r);
          c.arc(b.u * r + Math.cos(a) * s * 0.84, b.v * r + Math.sin(a) * s * 0.84, s * 0.27, 0, 7);
        }
        c.fill();
      }
    }
    c.restore();
  }
}

/* ---------------- Тот же арбуз из символов ---------------- */
const COLORS = ['#c4f267', '#70dd7a', '#ffdadb', '#a81436', '#c02c48', '#d8485c', '#ec6474', '#ff8c96'];
const source = self
  .replace(/\/\*[\s\S]*?\*\/|\/\/ .*/g, '')
  .replace(/[^!-~]/g, '');
const randomLetter = () => (Math.random() * 94) | 0;
type Glyph = { hx: number; hy: number; x: number; y: number; vx: number; vy: number; l: number; home: number; color: number; loose: number };
class Code {
  c: CanvasRenderingContext2D;
  /** все буквы всех цветов заранее нарисованы на одной картинке */
  atlas = document.createElement('canvas');
  mouse: Point = FAR;
  glyphs: Glyph[] = [];
  w = 0; h = 0; k = 1; cw = 0; aw = 0; ah = 0;
  constructor(public cv: HTMLCanvasElement) {
    this.c = cv.getContext('2d')!;
  }
  place(w: number, h: number, cx: number, cy: number, r: number) {
    const k = dpr();
    this.cv.width = w * k;
    this.cv.height = h * k;
    const rows = r > 380 ? grid.big : grid.small;
    const cw = (2 * r) / rows[0].length;
    const ch = (2 * r) / rows.length;
    Object.assign(this, { w, h, k, cw, aw: Math.ceil(cw * k * 1.15), ah: Math.ceil(ch * k * 1.15) });
    this.atlas.width = this.aw * 94;
    this.atlas.height = this.ah * COLORS.length;
    const a = this.atlas.getContext('2d')!;
    a.font = `800 ${(cw / 0.62) * k}px "JetBrains Mono", monospace`;
    a.textBaseline = 'middle';
    COLORS.forEach((color, j) => {
      a.fillStyle = color;
      for (let i = 0; i < 94; i++) a.fillText(String.fromCharCode(33 + i), i * this.aw, (j + 0.52) * this.ah);
    });
    const first = !this.glyphs.length;
    const glyphs: Glyph[] = [];
    let n = 0;
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const color = Number(row[i]) - 1;
        if (color < 0) continue;
        const hx = cx - r + i * cw;
        const hy = cy - r + j * ch;
        const l = source.charCodeAt(n++ % source.length) - 33;
        if (hy > h || hy < -ch) continue;
        glyphs.push({ hx, hy, x: hx, y: hy, vx: 0, vy: 0, l, home: l, color, loose: 0 });
      }
    });
    if (first && !still)
      for (const g of glyphs) {
        g.x = g.hx + (Math.random() - 0.2) * w * 0.5;
        g.y = g.hy - h * (0.4 + Math.random());
        g.loose = Math.random() * 26 + ((g.hx - cx + r) / r) * 14;
      }
    this.glyphs = glyphs;
  }
  boom(p: Point, radius: number, force: number) {
    for (const g of this.glyphs) {
      const dx = g.x - p.x;
      const dy = g.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d >= radius) continue;
      const f = (1 - d / radius) * force;
      g.vx += (dx / d) * f;
      g.vy += (dy / d) * f - f * 0.25;
      g.l = randomLetter();
      g.loose = 4 + Math.random() * 16;
    }
  }
  /** from - левее этой линии символы всё равно закрыты фото */
  draw(t: number, from: number) {
    const { c, aw, ah, k, mouse } = this;
    const radius = Math.max(70, this.cw * 13);
    const wave = (((t * 0.00022) % 1.6) - 0.3) * (this.w + this.h);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.cv.width, this.cv.height);
    for (const g of this.glyphs) {
      const dx = g.x - mouse.x;
      const dy = g.y - mouse.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < radius * radius) {
        const d = Math.sqrt(d2) || 1;
        const f = (1 - d / radius) * 3.4;
        g.vx += (dx / d) * f;
        g.vy += (dy / d) * f;
        if (Math.random() < 0.12) g.l = randomLetter();
      }
      if (g.loose > 0) {
        g.loose--;
        g.vx *= 0.95;
        g.vy = g.vy * 0.95 + 0.12;
      } else {
        g.vx = (g.vx + (g.hx - g.x) * 0.045) * 0.8;
        g.vy = (g.vy + (g.hy - g.y) * 0.045) * 0.8;
      }
      g.x += g.vx;
      g.y += g.vy;
      if (g.l !== g.home && Math.random() < 0.03) g.l = g.home;
      if (g.x < from - aw) continue;
      const lit = !still && g.color > 2 && Math.abs(g.hx + g.hy - wave) < 46;
      c.drawImage(this.atlas, g.l * aw, (lit ? 7 : g.color) * ah, aw, ah, g.x * k, g.y * k, aw, ah);
    }
  }
}

const page = $('.pfh');
const hero = $('[data-hero]');
const seam = $('[data-seam]');
const tip = $('[data-tip]');
const footer = $('[data-foot]');
const photo = new Photo($<HTMLCanvasElement>('[data-photo]'));
const code = new Code($<HTMLCanvasElement>('[data-code]'));
const whole = new Photo($<HTMLCanvasElement>('[data-whole]'));
let W = 0;
/** где разрез сейчас и куда едет, в долях ширины */
let cut = still ? 0.5 : 1;
let cutTo = 0.5;
let cutSpeed = 0;
let dragging = false;

function layout() {
  W = hero.clientWidth;
  const H = hero.clientHeight;
  const small = W < 760;
  const top = $('[data-say]').getBoundingClientRect().bottom - hero.getBoundingClientRect().top + (small ? 22 : -34);
  const r = small ? Math.max(W * 0.68, (H - top) * 0.62) : clamp(Math.min(W * 0.4, (H - top) * 1.02), 300, 600);
  photo.place(W, H, W / 2, top + r, r);
  code.place(W, H, W / 2, top + r, r);
  const w = whole.cv.clientWidth;
  const h = whole.cv.clientHeight;
  const R = Math.max(w, h) * 0.72;
  whole.place(w, h, w / 2, Math.min(90, h * 0.1) + R, R);
  whole.biteSize = Math.max(64, Math.min(w, h) * 0.11);
  measure();
}

/* ---------------- Первый экран: разрез, укусы, взрыв символов ---------------- */
const at = (e: MouseEvent, el: Element): Point => {
  const b = el.getBoundingClientRect();
  return { x: e.clientX - b.left, y: e.clientY - b.top };
};
const isUi = (e: Event) => !!(e.target as Element).closest('a, button, [data-seam]');
function say(e: MouseEvent, text = '') {
  if (!canHover) return;
  tip.style.opacity = text ? '1' : '0';
  if (!text) return;
  tip.textContent = text;
  tip.style.translate = `${Math.min(e.clientX + 18, innerWidth - 190)}px ${e.clientY + 16}px`;
}
seam.addEventListener('pointerdown', (e) => {
  dragging = true;
  seam.setPointerCapture(e.pointerId);
  seam.classList.add('is-on');
  say(e);
});
seam.addEventListener('pointermove', (e) => {
  if (dragging) cutTo = clamp(at(e, hero).x / W, 0.03, 0.97);
});
for (const n of ['pointerup', 'pointercancel'] as const)
  seam.addEventListener(n, () => {
    dragging = false;
    seam.classList.remove('is-on');
  });
seam.addEventListener('keydown', (e) => {
  const d = e.key === 'ArrowLeft' ? -0.05 : e.key === 'ArrowRight' ? 0.05 : 0;
  if (!d) return;
  e.preventDefault();
  cutTo = clamp(cutTo + d, 0.03, 0.97);
});

const onMelon = (p: Point) => Math.hypot(p.x - photo.cx, p.y - photo.cy) < photo.r;
hero.addEventListener('pointermove', (e) => {
  const p = at(e, hero);
  const right = p.x > cut * W;
  code.mouse = right && !dragging && e.pointerType === 'mouse' && !still ? p : FAR;
  if (isUi(e)) return say(e);
  if (right) say(e, onMelon(p) ? tip.dataset.break : '');
  else say(e, photo.hit(p) ? tip.dataset.bite : '');
});
hero.addEventListener('pointerleave', (e) => {
  code.mouse = FAR;
  say(e);
});
function spit(el: HTMLElement, p: Point) {
  if (still) return;
  for (let i = 0; i < 5; i++) {
    const seed = new Image();
    seed.src = `/portfolio/home/seed${i % 3}.webp`;
    seed.alt = '';
    seed.className = 'h-seed';
    seed.style.left = `${p.x}px`;
    seed.style.top = `${p.y}px`;
    el.append(seed);
    const vx = (Math.random() - 0.5) * 340;
    const up = 90 + Math.random() * 170;
    const frames = Array.from({ length: 11 }, (_, k) => {
      const q = k / 10;
      return { transform: `translate(${vx * q}px, ${-up * 4 * q * (1 - q) + 520 * q * q}px) rotate(${vx * q * 2}deg)`, opacity: q > 0.85 ? 0 : 1 };
    });
    seed.animate(frames, { duration: 1000 + Math.random() * 350 }).onfinish = () => seed.remove();
  }
}
function biteAt(target: Photo, p: Point, el: HTMLElement) {
  const h = target.hit(p);
  if (!h) return;
  target.bite(h, performance.now());
  spit(el, p);
}
hero.addEventListener('click', (e) => {
  if (isUi(e)) return;
  const p = at(e, hero);
  if (p.x <= cut * W) biteAt(photo, p, hero);
  else if (onMelon(p) && !still) code.boom(p, photo.r * 0.5, 26);
});
whole.cv.addEventListener('pointermove', (e) => say(e, whole.hit(at(e, whole.cv)) ? tip.dataset.bite : ''));
whole.cv.addEventListener('pointerleave', (e) => say(e));
whole.cv.addEventListener('click', (e) => biteAt(whole, at(e, whole.cv), footer));

/* ---------------- Прокрутка: ленты вбок, фраза по словам, веер карточек ---------------- */
const wide = matchMedia('(min-width: 761px)');
const strips = $$('[data-proj]').map((el) => ({ el, pin: $('[data-pin]', el), strip: $('[data-strip]', el), x: 0, go: 0, on: false }));
function measure() {
  for (const o of strips) {
    o.on = canHover && !still && wide.matches;
    if (!o.on) {
      o.el.style.height = '';
      o.strip.style.transform = '';
      continue;
    }
    o.strip.style.setProperty('--h', `${$('[data-head]', o.el).offsetHeight + 80}px`);
    o.go = Math.max(0, o.strip.scrollWidth - o.pin.clientWidth);
    o.el.style.height = `${o.pin.clientHeight + o.go}px`;
  }
}
const phrase = $('[data-phrase]');
const words = $$('span', phrase);
const fan = document.querySelector<HTMLElement>('[data-fan]');
const cards = fan ? $$('article', fan) : [];
function scroll() {
  const vh = innerHeight;
  for (const o of strips) {
    if (!o.on) continue;
    const b = o.el.getBoundingClientRect();
    if (b.bottom < 0 || b.top > vh) continue;
    const to = clamp(-b.top, 0, o.go);
    o.x += (to - o.x) * 0.2;
    if (Math.abs(to - o.x) < 0.3) o.x = to;
    o.strip.style.transform = `translate3d(${-o.x}px, 0, 0)`;
  }
  const p = phrase.getBoundingClientRect();
  if (p.bottom > -vh && p.top < vh * 2) {
    const lit = still ? words.length : clamp((vh * 0.88 - p.top) / (vh * 0.42 + p.height), 0, 1) * words.length;
    words.forEach((w, i) => (w.style.opacity = String(0.17 + 0.83 * clamp(lit - i, 0, 1))));
  }
  if (!fan) return;
  const top = fan.getBoundingClientRect().top;
  if (top > vh * 2) return;
  const fold = still || !wide.matches ? 0 : clamp((top - vh * 0.3) / (vh * 0.7), 0, 1);
  cards.forEach((c, i) => {
    const d = i - 1;
    c.style.transform = fold ? `translate(${-d * fold * 96}%, ${Math.abs(d) * fold * 30}px) rotate(${d * fold * 9}deg)` : '';
    c.style.zIndex = d ? '0' : '1';
  });
}

/* ---------------- Кадр ---------------- */
let heroSeen = true;
let footSeen = false;
let t0 = 0;
function frame(t: number) {
  t0 ||= t;
  if (heroSeen) {
    if (still) cut = cutTo;
    else if (t - t0 > 900 || dragging) {
      cutSpeed = (cutSpeed + (cutTo - cut) * 0.09) * 0.72;
      cut += cutSpeed;
    }
    hero.style.setProperty('--s', `${cut * 100}%`);
    seam.setAttribute('aria-valuenow', String(Math.round(cut * 100)));
    photo.draw(t);
    if (t - t0 > 850 || still) code.draw(t, cut * W);
  }
  if (footSeen) whole.draw(t);
  scroll();
  requestAnimationFrame(frame);
}
const seen = new IntersectionObserver((es) => {
  for (const e of es) {
    if (e.target === hero) heroSeen = e.isIntersecting;
    else footSeen = e.isIntersecting;
  }
});
seen.observe(hero);
seen.observe(footer);
melon.onload = () => (photo.dirty = whole.dirty = true);
melon.src = MELON;
// символам нужен загруженный шрифт, иначе нарисуются запасным
document.fonts
  .load('800 20px "JetBrains Mono"')
  .catch(() => {})
  .then(() => {
    new ResizeObserver(layout).observe(page.querySelector('[data-hero]')!);
    layout();
    requestAnimationFrame(frame);
  });
