// Терминал М: часы и смена языков на табло, пасхалка с самолётом
// и отрыв корешка у посадочного перед переходом.

type BoardLang = 'ru' | 'en' | 'fr' | 'zh';
type Board = Record<BoardLang, { title: string; cols: string[]; st: Record<string, string>; soon: string; secret: string }>;
type Data = {
  cycle: BoardLang[];
  board: Board;
  hints: Record<Stage, string>;
  pilot: string;
  secretHref: string;
};
type Stage = 'idle' | 'spool1' | 'spool2' | 'takeoff' | 'back';

const LANG_EVERY = 5000;

export function initTerminal() {
  const dataEl = document.getElementById('tm-data');
  if (!dataEl) return;
  const data = JSON.parse(dataEl.textContent || '{}') as Data;
  const root = document.documentElement;
  const reduce = () => root.dataset.motion === 'reduce';

  // ---------- Часы и дата ----------
  const clock = document.getElementById('tm-clock');
  const pad = (n: number) => String(n).padStart(2, '0');
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const tick = () => {
    const d = new Date();
    if (clock) clock.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };
  tick();
  setInterval(tick, 1000);
  const today = new Date();
  document.querySelectorAll<HTMLElement>('[data-date]').forEach((el) => (el.textContent = `${pad(today.getDate())}${months[today.getMonth()]}`));

  // ---------- Языки табло ----------
  // Перезапуск анимации «перелистывания» у элемента
  const flip = (el: Element, text: string, delay = 0) => {
    const e = el as HTMLElement;
    if (reduce()) {
      e.textContent = text;
      return;
    }
    e.style.animation = 'none';
    void e.offsetWidth;
    e.style.animation = '';
    e.style.animationDelay = `${delay}s`;
    e.textContent = text;
  };
  let li = 0;
  const setLang = () => {
    const code = data.cycle[li];
    const L = data.board[code];
    const title = document.querySelector('[data-b="title"]');
    if (title) flip(title, L.title);
    const codeEl = document.querySelector('[data-b="code"]');
    if (codeEl) codeEl.textContent = code === 'zh' ? '中文' : code.toUpperCase();
    document.querySelectorAll('[data-col]').forEach((el) => flip(el, L.cols[Number((el as HTMLElement).dataset.col)] ?? ''));
    const rows = Array.from(document.querySelectorAll<HTMLElement>('.tm-pr:not(.is-empty)'));
    rows.forEach((row, i) => {
      const delay = i * 0.12;
      const dest = row.querySelector<HTMLElement>('.tm-dest');
      if (dest?.dataset.dest) flip(dest, (JSON.parse(dest.dataset.dest) as Record<BoardLang, string>)[code], delay + 0.14);
      else if (dest?.hasAttribute('data-soon')) flip(dest, L.soon, delay + 0.14);
      else if (dest?.hasAttribute('data-secret')) flip(dest, L.secret, delay + 0.14);
      const st = row.querySelector<HTMLElement>('[data-st]');
      if (st) flip(st, L.st[st.dataset.st!] ?? '', delay + 0.28);
    });
  };
  if (data.cycle.length > 1) {
    setInterval(() => {
      if (document.hidden) return;
      li = (li + 1) % data.cycle.length;
      setLang();
    }, LANG_EVERY);
  }

  // ---------- Пасхалка: самолёт, 3 клика ----------
  const plane = document.getElementById('tm-plane');
  const wrap = plane?.parentElement;
  const hint = document.getElementById('tm-hint');
  const pilot = document.getElementById('tm-pilot');
  const secret = document.getElementById('tm-secret');
  const slot = document.querySelector<HTMLElement>('.is-secret-slot');
  let pokes = 0;
  let stage: Stage = 'idle';
  let open = false;
  const setStage = (s: Stage) => {
    stage = s;
    plane?.classList.remove('st-idle', 'st-spool1', 'st-spool2', 'st-takeoff', 'st-back');
    plane?.classList.add(`st-${s}`);
    wrap?.classList.toggle('is-spooling', s === 'spool1' || s === 'spool2');
    if (hint) hint.textContent = data.hints[s];
  };
  const setOpen = (v: boolean) => {
    open = v;
    if (pilot) pilot.hidden = !v;
    if (secret) secret.hidden = !v;
    slot?.classList.toggle('is-gone', v);
    if (v && secret) {
      // секретный рейс тоже «перелистывается» при появлении
      secret.querySelectorAll('.tm-flap').forEach((el, k) => flip(el, el.textContent ?? '', k * 0.07));
      setLang();
    }
  };
  plane?.addEventListener('click', () => {
    if (stage === 'takeoff') return;
    if (open) {
      pokes = 0;
      setOpen(false);
      setStage('idle');
      return;
    }
    pokes += 1;
    if (pokes < 3) return setStage(pokes === 1 ? 'spool1' : 'spool2');
    if (reduce()) {
      setStage('back');
      setOpen(true);
      return;
    }
    setStage('takeoff');
    setTimeout(() => {
      setStage('back');
      setOpen(true);
    }, 1300);
  });
  // Секретный рейс MK000 ведёт в комнату экипажа «Вне дома»
  secret?.addEventListener('click', () => (location.href = data.secretHref));

  // ---------- Посадочные: корешок отрывается, потом переход ----------
  document.querySelectorAll<HTMLAnchorElement>('.tm-bp').forEach((bp) => {
    bp.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || reduce()) return;
      e.preventDefault();
      bp.classList.add('is-torn');
      setTimeout(() => (location.href = bp.href), 550);
    });
  });
  // Назад из истории браузера: корешок снова на месте
  window.addEventListener('pageshow', () => document.querySelectorAll('.tm-bp.is-torn').forEach((b) => b.classList.remove('is-torn')));
}
