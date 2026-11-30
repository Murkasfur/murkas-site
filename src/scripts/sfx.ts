// Звуки интерфейса, синтезированные Web Audio - без файлов, ничего не грузится.
//   tap()        - мягкий «тык» по кнопке или ссылке
//   toggle(on)   - два коротких тона вверх (вкл) или вниз (выкл)
//   scratch      - шорох пластинки, громкость и тон зависят от скорости
// Кликовые звуки играют только при включённой настройке «Звуки» (localStorage murkas-theme.sound = 'on').
// Те же формулы повторены в tools/promo для звуковой дорожки промо-ролика.

const KEY = 'murkas-theme';
let ctx: AudioContext | null = null;
let master: GainNode | null = null;

export const soundEnabled = () => {
  try {
    return (JSON.parse(localStorage.getItem(KEY) || '{}') || {}).sound === 'on';
  } catch {
    return false;
  }
};

const audio = () => {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
};

/** Короткий щелчок шума - «касание» в начале звука */
function click(c: AudioContext, at: number, level: number, freq: number) {
  const len = Math.floor(c.sampleRate * 0.012);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = c.createBufferSource();
  src.buffer = buf;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = freq;
  bp.Q.value = 1.2;
  const g = c.createGain();
  g.gain.value = level;
  src.connect(bp).connect(g).connect(master!);
  src.start(at);
}

/** Тон с быстрым спадом высоты - «поп» */
function pop(c: AudioContext, at: number, from: number, to: number, dur: number, level: number) {
  const o = c.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + dur * 0.6);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(level, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(master!);
  o.start(at);
  o.stop(at + dur + 0.02);
}

export function tap() {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + 0.005;
  click(c, t, 0.35, 3200);
  pop(c, t, 1400, 520, 0.09, 0.22);
}

export function toggle(on: boolean) {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + 0.005;
  const [a, b] = on ? [660, 990] : [880, 587];
  click(c, t, 0.25, 2800);
  pop(c, t, a * 1.15, a, 0.07, 0.16);
  pop(c, t + 0.065, b * 1.15, b, 0.1, 0.18);
}

// ---------- скретч пластинки ----------
let scr: { src: AudioBufferSourceNode; bp: BiquadFilterNode; g: GainNode } | null = null;

export function scratchStart() {
  const c = audio();
  if (!c || scr) return;
  const len = c.sampleRate * 2;
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  // шум с редкими «потрескиваниями» винила
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.6 + (Math.random() < 0.0008 ? (Math.random() - 0.5) * 4 : 0);
  const src = c.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 2.5;
  bp.frequency.value = 600;
  const g = c.createGain();
  g.gain.value = 0;
  src.connect(bp).connect(g).connect(master!);
  src.start();
  scr = { src, bp, g };
}

/** speed - градусы поворота за кадр (знак = направление) */
export function scratchMove(speed: number) {
  if (!scr || !ctx) return;
  const v = Math.min(1, Math.abs(speed) / 25);
  const t = ctx.currentTime;
  scr.g.gain.cancelScheduledValues(t);
  scr.bp.frequency.cancelScheduledValues(t);
  scr.g.gain.setTargetAtTime(v * 0.5, t, 0.015);
  // палец остановился - шорох затихает сам
  scr.g.gain.setTargetAtTime(0, t + 0.07, 0.05);
  scr.bp.frequency.setTargetAtTime(350 + v * 2400 + (speed > 0 ? 200 : 0), t, 0.02);
}

export function scratchEnd() {
  if (!scr || !ctx) return;
  const s = scr;
  scr = null;
  s.g.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
  s.src.stop(ctx.currentTime + 0.2);
}

// ---------- клики по сайту ----------
let bound = false;
/** Вешает звук на нажатия кнопок, ссылок и переключателей. Звук - на pointerdown,
 *  чтобы успел прозвучать до перехода по ссылке. Клавиатура (Enter/пробел) - на click. */
export function bindClickSounds() {
  if (bound) return;
  bound = true;
  const target = (e: Event) =>
    e.target instanceof Element ? e.target.closest<HTMLElement>('a[href], button, [role="switch"], [role="button"], summary, [data-sound]') : null;
  const play = (el: HTMLElement) => {
    if (el.matches('[data-no-sound], .disc')) return;
    // переключатель: состояние ещё старое, звук - про то, каким он станет
    if (el.getAttribute('role') === 'switch') toggle(el.getAttribute('aria-checked') !== 'true');
    else tap();
  };
  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !soundEnabled()) return;
    const el = target(e);
    if (el) play(el);
  });
  document.addEventListener('click', (e) => {
    if ((e as MouseEvent).detail !== 0 || !soundEnabled()) return; // 0 = нажали с клавиатуры
    const el = target(e);
    if (el) play(el);
  });
}
