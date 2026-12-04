// Страница «Вне дома»: выбор члена экипажа на самолёте, «магнитные» плавающие аватарки,
// падение карточки и тряска страницы у высоких, правка экипажа.
// Ключ общий с /ikea, /countries и /wishlist, лежит в localStorage под тем же именем.
import { stationsHtml, cardHtml, manifestHtml, type CrewMember, type CrewLang } from '../lib/crew-view';
import { openDialog, closeDialog, bindDialog } from './dialog';
import { showSnackbar } from './snackbar';

type Data = { lang: CrewLang; crew: CrewMember[]; strings: Record<string, string>; selId: string };

const KEY_STORAGE = 'murkas-ikea-key';
const keyStore = {
  get: () => { try { return localStorage.getItem(KEY_STORAGE); } catch { return null; } },
  set: (v: string) => { try { localStorage.setItem(KEY_STORAGE, v); } catch { /* приватный режим */ } },
  del: () => { try { localStorage.removeItem(KEY_STORAGE); } catch { /* приватный режим */ } },
};

export function initCrew() {
  const dataEl = document.getElementById('cr-data');
  const root = document.getElementById('cr');
  const planeEl = document.getElementById('cr-plane');
  const stationsEl = document.getElementById('cr-stations');
  const card = document.getElementById('cr-card');
  const manifest = document.getElementById('cr-manifest');
  if (!dataEl || !root || !planeEl || !stationsEl || !card || !manifest) return;
  const data = JSON.parse(dataEl.textContent || '{}') as Data;
  const { lang, strings: S } = data;
  let crew = data.crew;
  let sel = data.selId;
  let editing = false;
  let key = keyStore.get();
  const html = document.documentElement;
  const reduce = () => html.dataset.motion === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Отрисовка ----------
  function renderAll() {
    if (!crew.some((m) => m.id === sel)) sel = crew[0]?.id ?? '';
    stationsEl!.innerHTML = stationsHtml(crew, sel);
    manifest!.innerHTML = manifestHtml(crew, sel);
    card!.innerHTML = cardHtml(crew.find((m) => m.id === sel), lang, editing);
    card!.hidden = !sel;
  }

  // ---------- Выбор ----------
  let quakeTimer = 0;
  function select(id: string) {
    const m = crew.find((x) => x.id === id);
    if (!m) return;
    sel = id;
    for (const el of root!.querySelectorAll<HTMLElement>('.cr-st, .cr-man')) {
      const on = el.dataset.id === id;
      el.classList.toggle('is-on', on);
      el.setAttribute('aria-pressed', String(on));
    }
    card!.innerHTML = cardHtml(m, lang, editing);
    card!.classList.remove('is-pop', 'is-drop');
    void card!.offsetWidth;
    if (reduce()) return;
    if (m.tall) {
      // Высокий: карточка падает сверху, а при «приземлении» трясётся вся страница
      card!.classList.add('is-drop');
      clearTimeout(quakeTimer);
      html.classList.remove('cr-quake');
      quakeTimer = window.setTimeout(() => {
        html.classList.add('cr-quake');
        quakeTimer = window.setTimeout(() => html.classList.remove('cr-quake'), 650);
      }, 480);
    } else card!.classList.add('is-pop');
  }

  function onPick(e: Event) {
    const b = (e.target as Element).closest<HTMLElement>('.cr-st, .cr-man');
    if (!b?.dataset.id) return;
    select(b.dataset.id);
    // На телефоне карточка под самолётом: показываем её
    if (matchMedia('(max-width: 900px)').matches) {
      const r = card!.getBoundingClientRect();
      if (r.top > innerHeight - 120) card!.scrollIntoView({ behavior: reduce() ? 'auto' : 'smooth', block: 'start' });
    }
  }
  stationsEl.addEventListener('click', onPick);
  manifest.addEventListener('click', onPick);

  // ---------- Аватарки тянутся к курсору ----------
  const RANGE = 130;
  let raf = 0;
  let px = 0;
  let py = 0;
  function magnet() {
    raf = 0;
    for (const st of stationsEl!.querySelectorAll<HTMLElement>('.cr-st')) {
      const r = st.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dx = px - cx;
      const dy = py - cy;
      const d = Math.hypot(dx, dy);
      const k = Math.max(0, 1 - d / RANGE);
      st.style.setProperty('--mx', `${(dx * k * 0.25).toFixed(1)}px`);
      st.style.setProperty('--my', `${(dy * k * 0.25).toFixed(1)}px`);
      st.style.setProperty('--s', (1 + k * 0.35).toFixed(3));
      st.style.zIndex = k > 0 ? String(10 + Math.round(k * 10)) : '';
    }
  }
  planeEl.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || reduce()) return;
    px = e.clientX;
    py = e.clientY;
    if (!raf) raf = requestAnimationFrame(magnet);
  });
  planeEl.addEventListener('pointerleave', () => {
    for (const st of stationsEl.querySelectorAll<HTMLElement>('.cr-st')) {
      st.style.removeProperty('--mx');
      st.style.removeProperty('--my');
      st.style.removeProperty('--s');
      st.style.zIndex = '';
    }
  });

  // ---------- API ----------
  async function api(body: unknown) {
    const res = await fetch('/api/crew', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
    });
    if (res.status === 401) {
      keyStore.del();
      key = null;
      setEditing(false);
      throw new Error('key');
    }
    if (!res.ok) throw new Error(String(res.status));
    return (await res.json()) as { ok: boolean; crew?: CrewMember[] };
  }

  async function send(body: unknown, okText: string) {
    try {
      const j = await api(body);
      if (j.crew) crew = j.crew;
      renderAll();
      showSnackbar(okText, { ms: 2500 });
      return true;
    } catch (err) {
      showSnackbar((err as Error).message === 'key' ? S.keyBad : S.saveFail, { error: true });
      return false;
    }
  }

  // ---------- Форма ----------
  const formDialog = document.getElementById('cr-form-dialog') as HTMLDialogElement | null;
  const form = document.getElementById('cr-form') as HTMLFormElement | null;
  const formTitle = document.getElementById('cr-form-title');
  const formSubmit = document.getElementById('cr-form-submit') as HTMLButtonElement | null;
  const postSel = document.getElementById('cr-post') as HTMLSelectElement | null;
  bindDialog(formDialog);

  function openForm(m?: CrewMember) {
    if (!form || !formDialog) return;
    form.reset();
    const set = (name: string, v: string) => {
      const el = form.elements.namedItem(name) as HTMLInputElement | null;
      if (el) el.value = v;
    };
    set('id', m?.id ?? '');
    for (const k of ['name', 'role', 'about', 'base', 'city', 'next', 'link', 'img', 'roleEn', 'aboutEn'] as const) set(k, m?.[k] ?? '');
    set('skills', m?.skills.join(', ') ?? '');
    (form.elements.namedItem('tall') as HTMLInputElement).checked = !!m?.tall;
    // Занятые посты подписаны, выбор такого поста снимет с него прошлого хозяина
    for (const o of Array.from(postSel?.options ?? [])) {
      if (!o.value) continue;
      const who = crew.find((x) => x.post === o.value && x.id !== m?.id);
      o.textContent = (o.dataset.label ?? o.value) + (who ? ` (${S.fTaken}: ${who.name})` : '');
    }
    if (postSel) postSel.value = m?.post ?? '';
    const en = form.querySelector('details');
    if (en) en.open = !!(m?.roleEn || m?.aboutEn);
    if (formTitle) formTitle.textContent = m ? `${S.formEdit}: ${m.name}` : S.formAdd;
    if (formSubmit) formSubmit.textContent = m ? S.fSave : S.fAddBtn;
    openDialog(formDialog);
    setTimeout(() => (form.elements.namedItem('name') as HTMLInputElement | null)?.focus(), 50);
  }

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const member = Object.fromEntries(new FormData(form).entries()) as Record<string, string>;
    if (formSubmit) formSubmit.disabled = true;
    const ok = await send({ op: 'put', member }, S.saved);
    if (formSubmit) formSubmit.disabled = false;
    if (ok && formDialog) closeDialog(formDialog);
  });

  card.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-act]');
    if (!b || !editing) return;
    const m = crew.find((x) => x.id === b.dataset.id);
    if (!m) return;
    if (b.dataset.act === 'edit') openForm(m);
    if (b.dataset.act === 'del' && window.confirm(`${S.confirmDel}: ${m.name}?`)) send({ op: 'del', id: m.id }, S.removed);
  });
  const addBtn = document.getElementById('cr-add');
  addBtn?.addEventListener('click', () => openForm());

  // ---------- Режим правки ----------
  const editBtn = document.getElementById('cr-edit');
  const keyDialog = document.getElementById('cr-key-dialog') as HTMLDialogElement | null;
  const keyForm = document.getElementById('cr-key-form') as HTMLFormElement | null;
  const keyInput = document.getElementById('cr-key') as HTMLInputElement | null;
  bindDialog(keyDialog);

  function setEditing(on: boolean) {
    editing = on;
    editBtn?.setAttribute('aria-pressed', String(on));
    const label = editBtn?.querySelector('span');
    if (label) label.textContent = on ? S.editOn : S.edit;
    if (addBtn) addBtn.hidden = !on;
    card!.innerHTML = cardHtml(crew.find((m) => m.id === sel), lang, editing);
  }

  editBtn?.addEventListener('click', () => {
    if (editing) return setEditing(false);
    if (key) return setEditing(true);
    if (keyDialog) openDialog(keyDialog);
    setTimeout(() => keyInput?.focus(), 50);
  });

  keyForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = keyInput?.value.trim() ?? '';
    if (!v) return;
    key = v;
    const btn = keyForm.querySelector<HTMLButtonElement>('[type="submit"]');
    if (btn) btn.disabled = true;
    try {
      await api({ check: true });
      keyStore.set(v);
      if (keyInput) keyInput.value = '';
      if (keyDialog) closeDialog(keyDialog);
      setEditing(true);
    } catch {
      key = null;
      showSnackbar(S.keyBad, { error: true });
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  // Свежий экипаж (HTML мог закэшироваться на полминуты)
  fetch('/api/crew')
    .then((r) => (r.ok ? (r.json() as Promise<{ crew?: CrewMember[] }>) : null))
    .then((j) => {
      if (!j?.crew || JSON.stringify(j.crew) === JSON.stringify(crew)) return;
      crew = j.crew;
      renderAll();
    })
    .catch(() => {});
}
