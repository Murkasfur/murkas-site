// Рисует сезонный фон на canvas позади страницы (components/Backdrop.astro).
// Положение каждой частицы - чистая функция от времени и её номера, состояния нет:
// при переходе на другую страницу снег продолжает падать с того же места.
import type { BackdropTheme, Density } from '../lib/backdrop-core';

type Mode = 'light' | 'dark';
type Shape = 'flake' | 'dot' | 'glow' | 'petal' | 'leaf' | 'maple' | 'heart' | 'bat' | 'confetti' | 'paw' | 'seed' | 'slice' | 'star';
type Layer = {
  shape: Shape;
  /** Доля частиц темы */
  share: number;
  /** Размер, px */
  size: [number, number];
  /** Скорость, px/с: вниз > 0, вверх < 0. У bat - по горизонтали */
  speed: [number, number];
  /** Размах покачивания, px */
  sway: number;
  /** Крутится на лету */
  spin?: number;
  /** Мерцает */
  twinkle?: boolean;
  alpha: number;
  light: string[];
  dark: string[];
};

const SNOW = { light: ['#8fb3cf', '#a9bfd6', '#d79aa6'], dark: ['#ffffff', '#dcecf7', '#ffdadb'] };
const snow = (k: number): Layer[] => [
  { shape: 'dot', share: 0.95 * k, size: [3, 8], speed: [18, 42], sway: 18, alpha: 0.7, ...SNOW },
  { shape: 'flake', share: 0.38 * k, size: [14, 30], speed: [26, 58], sway: 30, spin: 0.25, alpha: 0.75, ...SNOW },
];

const LAYERS: Record<BackdropTheme, Layer[]> = {
  winter: snow(1),
  newyear: [
    ...snow(1.15),
    { shape: 'star', share: 0.16, size: [8, 14], speed: [3, 8], sway: 6, twinkle: true, alpha: 0.9, light: ['#d99a1c', '#068730', '#ba0037'], dark: ['#ffd98a', '#d5ff7f', '#ffb2b7'] },
  ],
  spring: [
    { shape: 'petal', share: 0.75, size: [10, 20], speed: [18, 40], sway: 46, spin: 0.5, alpha: 0.75, light: ['#f3a3b4', '#f7bccb', '#eb8aa2'], dark: ['#ffb2c0', '#e88ba1', '#ffd6de'] },
  ],
  summer: [
    { shape: 'seed', share: 0.4, size: [8, 12], speed: [14, 30], sway: 20, spin: 0.4, alpha: 0.6, light: ['#30302f', '#5b3f41'], dark: ['#c9c6c3', '#8d8a87'] },
    { shape: 'slice', share: 0.2, size: [24, 38], speed: [12, 24], sway: 26, spin: 0.2, alpha: 0.8, light: ['#e8405f'], dark: ['#d63a58'] },
    { shape: 'glow', share: 0.3, size: [10, 20], speed: [-14, -5], sway: 40, twinkle: true, alpha: 0.7, light: ['#b6e35a', '#e9c84a'], dark: ['#d5ff7f', '#ffe48a'] },
  ],
  autumn: [
    { shape: 'maple', share: 0.35, size: [18, 32], speed: [20, 40], sway: 60, spin: 0.4, alpha: 0.75, light: ['#d8622b', '#c23a22', '#dc9a26'], dark: ['#e07a3f', '#c9492f', '#e0a63a'] },
    { shape: 'leaf', share: 0.4, size: [12, 22], speed: [22, 46], sway: 50, spin: 0.6, alpha: 0.7, light: ['#dc9a26', '#b9652b', '#8a9a2f'], dark: ['#e0a63a', '#b9652b', '#a8b84a'] },
  ],
  valentine: [
    { shape: 'heart', share: 0.65, size: [10, 26], speed: [-34, -14], sway: 26, alpha: 0.65, light: ['#e8405f', '#f08ba0', '#ba0037'], dark: ['#ff8da0', '#ffb2b7', '#d63a58'] },
  ],
  halloween: [
    { shape: 'bat', share: 0.24, size: [24, 46], speed: [34, 80], sway: 34, alpha: 0.75, light: ['#3b2a4a', '#30302f'], dark: ['#8d6fb0', '#6b5387'] },
    { shape: 'glow', share: 0.5, size: [8, 18], speed: [-26, -8], sway: 22, twinkle: true, alpha: 0.8, light: ['#f08a24', '#8d6fb0'], dark: ['#ff9d3d', '#b98cf0'] },
  ],
  canada: [
    { shape: 'maple', share: 0.6, size: [16, 32], speed: [20, 42], sway: 50, spin: 0.35, alpha: 0.75, light: ['#d4213d', '#ea7f8d'], dark: ['#ef4459', '#ffb2b7'] },
  ],
  party: [
    { shape: 'confetti', share: 1.1, size: [8, 14], speed: [34, 74], sway: 28, spin: 1.2, alpha: 0.85, light: ['#ba0037', '#068730', '#b6e35a', '#e9a92a', '#247da2'], dark: ['#ffb2b7', '#36a54a', '#d5ff7f', '#ffd98a', '#83d0f9'] },
  ],
};
const PAWS: Layer = { shape: 'paw', share: 0.22, size: [18, 30], speed: [-20, -8], sway: 16, alpha: 0.55, light: ['#ba0037', '#068730', '#8fb03a'], dark: ['#ffb2b7', '#36a54a', '#d5ff7f'] };

// Контуры в поле 24x24
const PATHS: Partial<Record<Shape, string>> = {
  heart: 'M12 21C5 15.5 2 12.2 2 8.3 2 5.3 4.3 3 7.2 3 9.1 3 10.9 4 12 5.6 13.1 4 14.9 3 16.8 3 19.7 3 22 5.3 22 8.3 22 12.2 19 15.5 12 21Z',
  petal: 'M12 22C5 17 4 9 9 2.5 10 4 11 4.6 12 4.8 13 4.6 14 4 15 2.5 20 9 19 17 12 22Z',
  leaf: 'M12 1C18 6 19.5 13 12.6 19.5L12.6 23 11.4 23 11.4 19.5C4.5 13 6 6 12 1Z',
  maple: 'M12 1 14 5.2 16.3 4 15.6 9.6 18.2 7 19 8.9 22.4 8.3 21.2 11.6 23 12.7 18 16.6 18.6 18.6 12.6 17.8 12.6 23 11.4 23 11.4 17.8 5.4 18.6 6 16.6 1 12.7 2.8 11.6 1.6 8.3 5 8.9 5.8 7 8.4 9.6 7.7 4 10 5.2Z',
  bat: 'M12 9.2 12.9 7.4 13.6 9.4C15 9 16 7.6 16.4 5.8 19.6 6.6 22.4 9.2 23.6 13.4 21.6 12.2 19.6 12.4 18.4 14.2 17 13 15 13.2 14 15 13.4 16 12.6 17.2 12 18.4 11.4 17.2 10.6 16 10 15 9 13.2 7 13 5.6 14.2 4.4 12.4 2.4 12.2.4 13.4 1.6 9.2 4.4 6.6 7.6 5.8 8 7.6 9 9 10.4 9.4L11.1 7.4Z',
  seed: 'M12 3C16 9 17.5 13 17.5 16 17.5 19.3 15 21.5 12 21.5 9 21.5 6.5 19.3 6.5 16 6.5 13 8 9 12 3Z',
  star: 'M12 1C12.9 8 16 11.1 23 12 16 12.9 12.9 16 12 23 11.1 16 8 12.9 1 12 8 11.1 11.1 8 12 1Z',
  paw: 'M12 11.5C15 11.5 18.5 15.2 18.5 18.2 18.5 20.2 17 21.2 15.2 21 14 20.9 13 20.6 12 20.6 11 20.6 10 20.9 8.8 21 7 21.2 5.5 20.2 5.5 18.2 5.5 15.2 9 11.5 12 11.5ZM6.5 10.2A2.2 2.9 0 1 1 2.1 10.2 2.2 2.9 0 1 1 6.5 10.2ZM11.2 6A2.2 3 0 1 1 6.8 6 2.2 3 0 1 1 11.2 6ZM17.2 6A2.2 3 0 1 1 12.8 6 2.2 3 0 1 1 17.2 6ZM21.9 10.2A2.2 2.9 0 1 1 17.5 10.2 2.2 2.9 0 1 1 21.9 10.2Z',
};

/** Заранее нарисованная картинка частицы: дальше только drawImage, это дёшево */
function sprite(shape: Shape, color: string, size: number) {
  const c = document.createElement('canvas');
  c.width = c.height = Math.ceil(size);
  const g = c.getContext('2d')!;
  g.scale(c.width / 24, c.height / 24);
  g.fillStyle = g.strokeStyle = color;
  if (shape === 'dot' || shape === 'glow') {
    const grad = g.createRadialGradient(12, 12, 0, 12, 12, 12);
    grad.addColorStop(0, color);
    grad.addColorStop(shape === 'dot' ? 0.55 : 0.18, shape === 'dot' ? color : `${color}88`);
    grad.addColorStop(1, `${color}00`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 24, 24);
  } else if (shape === 'flake') {
    g.lineWidth = 1.5;
    g.lineCap = 'round';
    g.translate(12, 12);
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      g.moveTo(0, 0);
      g.lineTo(0, -10.5);
      g.moveTo(-2.8, -9);
      g.lineTo(0, -6.4);
      g.lineTo(2.8, -9);
      g.moveTo(-1.9, -5.2);
      g.lineTo(0, -3.5);
      g.lineTo(1.9, -5.2);
      g.rotate(Math.PI / 3);
    }
    g.stroke();
  } else if (shape === 'confetti') {
    g.fillRect(7, 3, 10, 18);
  } else if (shape === 'slice') {
    // арбузная долька: корка, белый слой, мякоть, косточки
    const half = (r: number, fill: string) => {
      g.fillStyle = fill;
      g.beginPath();
      g.arc(12, 7, r, 0, Math.PI);
      g.fill();
    };
    half(11, '#068730');
    half(9.2, '#e9f7c8');
    half(8.2, color);
    g.fillStyle = '#30302f';
    for (const [x, y] of [[8, 9.5], [12, 11.5], [16, 9.5]]) {
      g.beginPath();
      g.ellipse(x, y, 0.7, 1.1, 0, 0, 7);
      g.fill();
    }
  } else {
    g.fill(new Path2D(PATHS[shape]!));
  }
  return c;
}

type P = { layer: Layer; img: HTMLCanvasElement; size: number; x: number; y: number; v: number; phase: number; depth: number };

export function startBackdrop(canvas: HTMLCanvasElement) {
  const root = document.documentElement;
  const g = canvas.getContext('2d');
  const theme = canvas.dataset.theme as BackdropTheme;
  if (!g || !LAYERS[theme]) return;
  const layers = canvas.dataset.paws === '1' ? [...LAYERS[theme], PAWS] : LAYERS[theme];
  const density = { low: 0.5, mid: 1, high: 1.7 }[(canvas.dataset.density as Density) ?? 'mid'] ?? 1;

  let W = 0;
  let H = 0;
  let parts: P[] = [];
  let raf = 0;

  /** Постоянный «случайный» набор чисел: на каждой странице частицы одни и те же */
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
    const mode: Mode = root.dataset.mode === 'dark' ? 'dark' : 'light';
    const total = Math.min(110, Math.max(26, (W * H) / 15000)) * density;
    const rnd = random();
    const sprites = new Map<string, HTMLCanvasElement>();
    parts = layers.flatMap((layer) =>
      Array.from({ length: Math.max(1, Math.round(total * layer.share)) }, () => {
        const depth = rnd(); // 0 - далеко (мелкие и медленные), 1 - близко
        const mix = ([a, b]: [number, number]) => a + (b - a) * depth;
        const color = layer[mode][Math.floor(rnd() * layer[mode].length)];
        const id = layer.shape + color;
        if (!sprites.has(id)) sprites.set(id, sprite(layer.shape, color, layer.size[1] * dpr));
        return { layer, img: sprites.get(id)!, size: mix(layer.size), x: rnd(), y: rnd(), v: mix(layer.speed), phase: rnd() * 6.283, depth };
      }),
    );
  }

  const wrap = (v: number, max: number) => ((v % max) + max) % max;

  function draw() {
    const t = Date.now() / 1000;
    const scroll = scrollY;
    g!.clearRect(0, 0, W, H);
    for (const p of parts) {
      const { layer, size } = p;
      const pad = size + layer.sway;
      const wave = Math.sin(t * 0.6 + p.phase);
      let x: number;
      let y: number;
      let angle = 0;
      let flap = 1;
      if (layer.shape === 'bat') {
        const dir = p.phase > 3.14 ? 1 : -1;
        x = wrap(p.x * W + dir * p.v * t, W + pad * 2) - pad;
        y = p.y * H * 0.8 + Math.sin(t * 1.1 + p.phase) * layer.sway;
        flap = 0.6 + 0.4 * Math.abs(Math.sin(t * 5 + p.phase));
      } else {
        x = wrap(p.x * W + wave * layer.sway, W + pad) - pad / 2;
        y = p.y * H + p.v * t;
        angle = layer.spin ? p.phase + t * layer.spin * (p.phase > 3.14 ? 1 : -1) : wave * 0.25;
        if (layer.shape === 'confetti' || layer.shape === 'petal') flap = Math.cos(t * 1.6 + p.phase);
      }
      // ближние частицы сильнее сдвигаются при прокрутке - появляется глубина
      y = wrap(y - scroll * (0.08 + 0.22 * p.depth), H + pad * 2) - pad;
      g!.globalAlpha = layer.alpha * (0.45 + 0.55 * p.depth) * (layer.twinkle ? 0.55 + 0.45 * Math.sin(t * 1.8 + p.phase * 3) : 1);
      g!.save();
      g!.translate(x, y);
      if (angle) g!.rotate(angle);
      if (flap !== 1) g!.scale(layer.shape === 'bat' ? 1 : flap, layer.shape === 'bat' ? flap : 1);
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
