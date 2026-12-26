// Рисует сезонный фон на canvas позади страницы (components/Backdrop.astro) по правилам Material 3:
// плоские фигуры из Murkas M3 Kit, цвета - роли темы (--md-*), без размытия и градиентов.
// Крупные фигуры у краёв медленно вращаются и перетекают друг в друга, мелкие падают или поднимаются.
// Положение - чистая функция от времени, состояния нет: при переходе на другую страницу
// снег продолжает падать с того же места.
import { M3_SHAPES, type M3Shape } from '../data/m3-shapes';
import type { BackdropTheme, Density } from '../lib/backdrop-core';

// Роли цвета: [светлая тема, тёмная тема]. Те же, что в макете
const ROLES = {
  neutral: ['surface-container-high', 'surface-container-high'],
  pink: ['primary-fixed', 'on-primary-fixed-variant'],
  lime: ['tertiary-fixed', 'on-tertiary-fixed-variant'],
  frost: ['outline-variant', 'primary-fixed'],
  ice: ['surface-dim', 'outline'],
  blush: ['primary-fixed-dim', 'on-primary-fixed-variant'],
  leaf: ['tertiary-fixed-dim', 'on-tertiary-fixed-variant'],
  red: ['primary', 'primary-container'],
  green: ['secondary-container', 'secondary-container'],
  limeSmall: ['tertiary-container', 'tertiary-container'],
  ink: ['inverse-surface', 'outline'],
} as const;
type Role = keyof typeof ROLES;

/** Кроме фигур кита: иконки Material Symbols (ac_unit, pets) и две сборки из фигур кита */
type Small = M3Shape | 'snowflake' | 'paw' | 'slice' | 'ghostFace';
type Layer = {
  shape: Small;
  role: Role;
  /** Доля мелких фигур темы */
  share: number;
  /** Размер, px */
  size: [number, number];
  /** Скорость, px/с: вниз > 0, вверх < 0 */
  speed: [number, number];
  /** Размах покачивания, px */
  sway: number;
  /** Скорость вращения, рад/с. Без неё фигура только покачивается */
  spin?: number;
};
type Theme = {
  /** Крупные фигуры: [форма, во что перетекает, роль]. Места: слева сверху, справа снизу, внизу */
  big: [M3Shape, M3Shape, Role][];
  small: Layer[];
};

const SNOWFLAKE = { shape: 'snowflake', role: 'frost', size: [16, 34], speed: [22, 52], sway: 28, spin: 0.25 } satisfies Omit<Layer, 'share'>;
const SNOW_DOT = { shape: 'circle', role: 'ice', size: [6, 14], speed: [18, 40], sway: 18 } satisfies Omit<Layer, 'share'>;
const SNOW_CLOVER = { shape: 'clover8', role: 'blush', size: [14, 28], speed: [16, 34], sway: 24, spin: 0.2 } satisfies Omit<Layer, 'share'>;

const THEMES: Record<BackdropTheme, Theme> = {
  newyear: {
    big: [['cookie12', 'softBurst', 'pink'], ['softBurst', 'cookie9', 'lime'], ['circle', 'clover8', 'blush']],
    small: [
      { ...SNOWFLAKE, share: 0.45 },
      { ...SNOW_DOT, share: 0.35 },
      { ...SNOW_CLOVER, share: 0.14 },
      { shape: 'verySunny', role: 'leaf', share: 0.1, size: [16, 28], speed: [12, 26], sway: 20, spin: 0.3 },
    ],
  },
  winter: {
    big: [['clover8', 'cookie12', 'pink'], ['cookie12', 'softBurst', 'lime'], ['circle', 'cookie9', 'blush']],
    small: [{ ...SNOWFLAKE, share: 0.5 }, { ...SNOW_DOT, share: 0.4 }, { ...SNOW_CLOVER, share: 0.12 }],
  },
  spring: {
    big: [['flower', 'clover8', 'pink'], ['clover8', 'flower', 'lime'], ['clover4', 'puffyDiamond', 'blush']],
    small: [
      { shape: 'flower', role: 'blush', share: 0.4, size: [18, 36], speed: [16, 34], sway: 40, spin: 0.35 },
      { shape: 'oval', role: 'blush', share: 0.25, size: [10, 20], speed: [20, 42], sway: 46, spin: 0.6 },
      { shape: 'clover4', role: 'leaf', share: 0.2, size: [16, 30], speed: [14, 30], sway: 30, spin: 0.3 },
    ],
  },
  summer: {
    big: [['verySunny', 'sunny', 'pink'], ['sunny', 'verySunny', 'lime'], ['semicircle', 'circle', 'blush']],
    small: [
      { shape: 'slice', role: 'red', share: 0.25, size: [24, 42], speed: [14, 28], sway: 26, spin: 0.2 },
      { shape: 'oval', role: 'ink', share: 0.28, size: [8, 14], speed: [18, 36], sway: 20, spin: 0.4 },
      { shape: 'sunny', role: 'leaf', share: 0.25, size: [16, 30], speed: [12, 26], sway: 24, spin: 0.3 },
    ],
  },
  autumn: {
    big: [['fan', 'gem', 'pink'], ['cookie7', 'puffyDiamond', 'lime'], ['oval', 'pill', 'blush']],
    small: [
      { shape: 'fan', role: 'red', share: 0.25, size: [16, 32], speed: [20, 42], sway: 54, spin: 0.5 },
      { shape: 'fan', role: 'blush', share: 0.25, size: [16, 30], speed: [18, 38], sway: 50, spin: 0.45 },
      { shape: 'oval', role: 'leaf', share: 0.3, size: [12, 24], speed: [22, 44], sway: 46, spin: 0.6 },
    ],
  },
  valentine: {
    big: [['puffy', 'puffyDiamond', 'pink'], ['heart', 'heart', 'lime'], ['circle', 'clover4', 'blush']],
    small: [
      { shape: 'heart', role: 'red', share: 0.3, size: [14, 32], speed: [-34, -14], sway: 24 },
      { shape: 'heart', role: 'blush', share: 0.42, size: [14, 34], speed: [-30, -12], sway: 28 },
    ],
  },
  halloween: {
    big: [['ghost', 'ghost', 'pink'], ['boom', 'burst', 'lime'], ['softBoom', 'softBurst', 'blush']],
    small: [
      { shape: 'ghostFace', role: 'ink', share: 0.32, size: [22, 44], speed: [-30, -12], sway: 34 },
      { shape: 'softBurst', role: 'red', share: 0.16, size: [14, 28], speed: [-22, -8], sway: 20, spin: 0.3 },
      { shape: 'circle', role: 'leaf', share: 0.3, size: [6, 14], speed: [-26, -8], sway: 22 },
    ],
  },
  canada: {
    big: [['boom', 'burst', 'pink'], ['burst', 'softBurst', 'lime'], ['circle', 'cookie12', 'blush']],
    small: [
      { shape: 'boom', role: 'red', share: 0.28, size: [20, 40], speed: [16, 34], sway: 26, spin: 0.35 },
      { shape: 'burst', role: 'blush', share: 0.28, size: [18, 34], speed: [16, 34], sway: 26, spin: 0.3 },
      { shape: 'circle', role: 'red', share: 0.2, size: [6, 14], speed: [18, 40], sway: 18 },
    ],
  },
  party: {
    big: [['pill', 'oval', 'pink'], ['puffyDiamond', 'clover4', 'lime'], ['triangle', 'circle', 'blush']],
    small: (
      [['pill', 'green'], ['triangle', 'red'], ['diamond', 'limeSmall'], ['semicircle', 'blush'], ['square', 'red']] as [M3Shape, Role][]
    ).map(([shape, role]) => ({ shape, role, share: 0.18, size: [14, 28], speed: [30, 66], sway: 28, spin: 0.9 })),
  },
};
const PAWS: Layer = { shape: 'paw', role: 'limeSmall', share: 0.2, size: [22, 36], speed: [-20, -8], sway: 16 };

// Material Symbols, поле 24x24
const AC_UNIT =
  'M22 11h-4.17l3.24-3.24-1.41-1.42L15 11h-2V9l4.66-4.66-1.42-1.41L13 6.17V2h-2v4.17L7.76 2.93 6.34 4.34 11 9v2H9L4.34 6.34 2.93 7.76 6.17 11H2v2h4.17l-3.24 3.24 1.41 1.42L9 13h2v2l-4.66 4.66 1.42 1.41L11 17.83V22h2v-4.17l3.24 3.24 1.42-1.41L13 15v-2h2l4.66 4.66 1.41-1.42L17.83 13H22z';
const PETS =
  'M4.5 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zm4.5-4a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zm6 0a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zm4.5 4a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zm-2.2 4.4c-.87-1.02-1.6-1.89-2.48-2.91-.46-.54-1.05-1.08-1.75-1.32-.11-.04-.22-.07-.33-.09-.25-.04-.52-.04-.78-.04s-.53 0-.79.05c-.11.02-.22.05-.33.09-.7.24-1.28.78-1.75 1.32-.87 1.02-1.6 1.89-2.48 2.91-1.31 1.31-2.92 2.76-2.62 4.79.29 1.02 1.02 2.03 2.33 2.32.73.15 3.06-.44 5.54-.44h.18c2.48 0 4.81.58 5.54.44 1.31-.29 2.04-1.31 2.33-2.32.31-2.04-1.3-3.49-2.61-4.8z';

/** Картинка мелкой фигуры рисуется один раз, дальше только drawImage */
function sprite(shape: Small, role: Role, size: number, color: (role: string) => string, dark: 0 | 1) {
  const c = document.createElement('canvas');
  c.width = c.height = Math.ceil(size);
  const g = c.getContext('2d')!;
  const fill = (d: string, css: string, scale = 1, dx = 0, dy = 0, box = 380) => {
    g.save();
    g.scale(c.width / box, c.height / box);
    g.translate(dx, dy);
    g.scale(scale, scale);
    g.fillStyle = css;
    g.fill(new Path2D(d));
    g.restore();
  };
  const main = color(ROLES[role][dark]);
  if (shape === 'snowflake') fill(AC_UNIT, main, 1, 0, 0, 24);
  else if (shape === 'paw') fill(PETS, main, 1, 0, 0, 24);
  else if (shape === 'slice') {
    // арбузная долька: корка, светлый слой, мякоть
    fill(M3_SHAPES.semicircle, color('secondary-container'));
    fill(M3_SHAPES.semicircle, color('tertiary-fixed'), 0.84, 30, 42);
    fill(M3_SHAPES.semicircle, color('primary-container'), 0.7, 57, 76);
  } else if (shape === 'ghostFace') {
    fill(M3_SHAPES.ghost, main);
    g.globalCompositeOperation = 'destination-out';
    fill(M3_SHAPES.circle, '#000', 0.2, 104, 120);
    fill(M3_SHAPES.circle, '#000', 0.2, 200, 120);
  } else fill(M3_SHAPES[shape], main);
  return c;
}

/** Контур в полярных координатах от центра: так любую фигуру можно плавно перетечь в любую */
const STEPS = 360;
const profiles = new Map<M3Shape, Float32Array>();
function profile(shape: M3Shape) {
  const ready = profiles.get(shape);
  if (ready) return ready;
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', M3_SHAPES[shape]);
  const len = path.getTotalLength();
  const out = new Float32Array(STEPS).fill(-1);
  const N = STEPS * 4;
  for (let i = 0; i < N; i++) {
    const p = path.getPointAtLength((len * i) / N);
    const a = Math.round((Math.atan2(p.y - 190, p.x - 190) / (Math.PI * 2) + 1) * STEPS) % STEPS;
    out[a] = Math.max(out[a], Math.hypot(p.x - 190, p.y - 190) / 190);
  }
  // углы, куда не попала ни одна точка, берём между соседями
  for (let i = 0; i < STEPS; i++) {
    if (out[i] >= 0) continue;
    let a = 1, b = 1;
    while (out[(i - a + STEPS) % STEPS] < 0) a++;
    while (out[(i + b) % STEPS] < 0) b++;
    out[i] = (out[(i - a + STEPS) % STEPS] * b + out[(i + b) % STEPS] * a) / (a + b);
  }
  profiles.set(shape, out);
  return out;
}

/** Пружина M3 Expressive: быстро разгоняется, чуть проскакивает и успокаивается */
const spring = (s: number) => (s <= 0 ? 0 : s >= 2 ? 1 : 1 - Math.exp(-5 * s) * (Math.cos(4.4 * s) + 1.136 * Math.sin(4.4 * s)));
const HOLD = 6; // с между превращениями
const SCALE = 1.3; // насколько мелкие фигуры крупнее базовых размеров

const PLACES = [
  { x: 0.02, y: 0.1, k: 1, turn: 150 },
  { x: 0.97, y: 0.86, k: 1.2, turn: -190 },
  { x: 0.36, y: 1.03, k: 0.7, turn: 130 },
  { x: 1.0, y: 0.08, k: 0.62, turn: -120 },
  { x: -0.01, y: 0.66, k: 0.5, turn: 100 },
];
/** Эти фигуры не вращаем, а чуть покачиваем: вверх ногами они не читаются */
const UPRIGHT = new Set<Small>(['heart', 'ghost', 'ghostFace', 'paw']);

type P = { layer: Layer; img: HTMLCanvasElement; size: number; x: number; y: number; v: number; phase: number; depth: number };

export function startBackdrop(canvas: HTMLCanvasElement) {
  const root = document.documentElement;
  const g = canvas.getContext('2d');
  const theme = THEMES[canvas.dataset.season as BackdropTheme];
  if (!g || !theme) return;
  const layers = canvas.dataset.paws === '1' ? [...theme.small, PAWS] : theme.small;
  const density = { low: 0.5, mid: 1, high: 1.7 }[(canvas.dataset.density as Density) ?? 'mid'] ?? 1;

  let W = 0;
  let H = 0;
  let parts: P[] = [];
  let bigColors: string[] = [];
  let raf = 0;

  /** Постоянный «случайный» набор чисел: на каждой странице фигуры одни и те же */
  const random = () => {
    let s = 20261226;
    return () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  function build() {
    W = innerWidth;
    H = innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    g!.setTransform(dpr, 0, 0, dpr, 0, 0);
    const css = getComputedStyle(root);
    const color = (role: string) => css.getPropertyValue(`--md-${role}`).trim();
    const dark = root.dataset.mode === 'dark' ? 1 : 0;
    bigColors = theme.big.map(([, , role]) => color(ROLES[role][dark]));
    const total = Math.min(130, Math.max(34, (W * H) / 11000)) * density;
    const rnd = random();
    parts = layers.flatMap((layer) => {
      const img = sprite(layer.shape, layer.role, layer.size[1] * SCALE * dpr, color, dark);
      return Array.from({ length: Math.max(1, Math.round(total * layer.share)) }, () => {
        const depth = rnd(); // 0 - далеко (мелкие и медленные), 1 - близко
        const mix = ([a, b]: [number, number]) => a + (b - a) * depth;
        return { layer, img, size: mix(layer.size) * SCALE, x: rnd(), y: rnd(), v: mix(layer.speed), phase: rnd() * 6.283, depth };
      });
    });
  }

  const wrap = (v: number, max: number) => ((v % max) + max) % max;

  function drawBig(t: number, scroll: number) {
    const base = Math.min(700, 230 + W * 0.25);
    PLACES.forEach((place, i) => {
      const [from, to] = theme.big[i % theme.big.length];
      // фигуры меняются по очереди, а не все разом
      const clock = t / HOLD + i / 3;
      const n = Math.floor(clock);
      const k = spring((clock - n) * HOLD);
      const [a, b] = n % 2 ? [profile(from), profile(to)] : [profile(to), profile(from)];
      const r = (base * place.k) / 2;
      const angle = UPRIGHT.has(from) ? Math.sin(t / 5 + i) * 0.12 : ((t / place.turn) % 1) * Math.PI * 2;
      const cx = W * place.x;
      const cy = H * place.y - Math.min(scroll * 0.06, 80);
      g!.beginPath();
      for (let s = 0; s < STEPS; s++) {
        const rad = r * (a[s] + (b[s] - a[s]) * k);
        const th = (s / STEPS) * Math.PI * 2 + angle;
        g!.lineTo(cx + Math.cos(th) * rad, cy + Math.sin(th) * rad);
      }
      g!.closePath();
      g!.fillStyle = bigColors[i % bigColors.length];
      g!.fill();
    });
  }

  function draw() {
    const t = Date.now() / 1000;
    const scroll = scrollY;
    g!.clearRect(0, 0, W, H);
    drawBig(t, scroll);
    for (const p of parts) {
      const { layer, size } = p;
      const pad = size + layer.sway;
      const wave = Math.sin(t * 0.6 + p.phase);
      const x = wrap(p.x * W + wave * layer.sway, W + pad) - pad / 2;
      // ближние фигуры сильнее сдвигаются при прокрутке - появляется глубина
      const y = wrap(p.y * H + p.v * t - scroll * (0.08 + 0.22 * p.depth), H + pad * 2) - pad;
      const angle = layer.spin ? p.phase + t * layer.spin * (p.phase > 3.14 ? 1 : -1) : wave * 0.25;
      g!.save();
      g!.translate(x, y);
      g!.rotate(angle);
      g!.drawImage(p.img, -size / 2, -size / 2, size, size);
      g!.restore();
    }
  }

  const loop = () => {
    draw();
    raf = requestAnimationFrame(loop);
  };
  /** Выключено - пусто; «Меньше анимаций» - один неподвижный кадр; вкладка скрыта - пауза */
  function update() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (root.dataset.backdrop === 'off' || document.hidden) return;
    if (root.dataset.motion === 'reduce') draw();
    else loop();
  }
  const rebuild = () => {
    build();
    update();
  };

  rebuild();
  let w = innerWidth;
  addEventListener('resize', () => {
    // на телефоне адресная строка меняет только высоту - из-за неё снег не пересобираем
    if (innerWidth === w && innerHeight <= H) return;
    w = innerWidth;
    rebuild();
  });
  document.addEventListener('visibilitychange', update);
  new MutationObserver(rebuild).observe(root, { attributes: true, attributeFilter: ['data-mode', 'data-motion', 'data-backdrop'] });
}
