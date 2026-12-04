// Страница «Хочу в будущем»: фильтры, кнопка STOP и правка чемоданов.
// Ключ общий с /ikea и /countries, лежит в localStorage под тем же именем.
import { beltHtml, beltOrder, type WishItem, type WishLang } from '../lib/wishlist-view';
import { openDialog, closeDialog, bindDialog } from './dialog';
import { showSnackbar } from './snackbar';

type Data = { lang: WishLang; items: WishItem[]; strings: Record<string, string> };
type Filter = 'all' | 'dream' | 'plan' | 'save' | 'work' | 'done';

const KEY_STORAGE = 'murkas-ikea-key';
const keyStore = {
  get: () => { try { return localStorage.getItem(KEY_STORAGE); } catch { return null; } },
  set: (v: string) => { try { localStorage.setItem(KEY_STORAGE, v); } catch { /* приватный режим */ } },
  del: () => { try { localStorage.removeItem(KEY_STORAGE); } catch { /* приватный режим */ } },
};

export function initWishlist() {
  const dataEl = document.getElementById('wl-data');
  const root = document.getElementById('wl');
  const grid = document.getElementById('wl-grid');
  if (!dataEl || !root || !grid) return;
  const { lang, strings: S } = JSON.parse(dataEl.textContent || '{}') as Data;
  let items = (JSON.parse(dataEl.textContent || '{}') as Data).items;
  let filter: Filter = 'all';
  let editing = false;
  let key = keyStore.get();

  const matches = (x: WishItem) => filter === 'all' || x.kind === filter || x.st === filter;

  function render() {
    const shown = beltOrder(items).filter(matches);
    grid!.innerHTML = beltHtml(shown, lang, editing);
    const n = {
      dream: items.filter((x) => x.kind === 'dream').length,
      plan: items.filter((x) => x.kind === 'plan').length,
      work: items.filter((x) => x.st === 'work').length,
      done: items.filter((x) => x.st === 'done').length,
    };
    for (const [k, v] of Object.entries(n)) {
      const el = root!.querySelector(`[data-n="${k}"]`);
      if (el) el.textContent = String(v);
    }
  }

  // ---------- Фильтры ----------
  const filtersEl = document.getElementById('wl-filters');
  filtersEl?.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-f]');
    if (!b) return;
    filter = b.dataset.f as Filter;
    filtersEl.querySelectorAll('[data-f]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    render();
  });

  // ---------- STOP ----------
  const stopBtn = document.getElementById('wl-stop');
  const stopText = document.getElementById('wl-stop-text');
  stopBtn?.addEventListener('click', () => {
    const on = !root.classList.contains('is-stopped');
    root.classList.toggle('is-stopped', on);
    stopBtn.setAttribute('aria-pressed', String(on));
    if (stopText) stopText.textContent = on ? S.stopped : S.running;
  });

  // ---------- API ----------
  async function api(body: unknown) {
    const res = await fetch('/api/wishlist', {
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
    return (await res.json()) as { ok: boolean; items?: WishItem[] };
  }

  async function send(body: unknown, okText: string) {
    try {
      const j = await api(body);
      if (j.items) items = j.items;
      render();
      showSnackbar(okText, { ms: 2500 });
      return true;
    } catch (err) {
      showSnackbar((err as Error).message === 'key' ? S.keyBad : S.saveFail, { error: true });
      return false;
    }
  }

  // ---------- Форма чемодана ----------
  const itemDialog = document.getElementById('wl-item-dialog') as HTMLDialogElement | null;
  const form = document.getElementById('wl-item-form') as HTMLFormElement | null;
  const formTitle = document.getElementById('wl-form-title');
  const formSubmit = document.getElementById('wl-form-submit');
  const moveBox = document.getElementById('wl-move');
  bindDialog(itemDialog);

  function setField(name: string, value: string) {
    const el = form?.elements.namedItem(name);
    if (!el) return;
    if (el instanceof RadioNodeList) {
      el.value = value;
      if (!el.value && el[0]) (el[0] as HTMLInputElement).checked = true;
    } else (el as HTMLInputElement).value = value;
  }

  function openForm(it?: WishItem) {
    if (!form || !itemDialog) return;
    form.reset();
    const v = it ?? ({ kind: 'plan', st: 'idea' } as Partial<WishItem>);
    for (const k of ['id', 'title', 'code', 'when', 'desc', 'link', 'linkLabel', 'titleEn', 'whenEn', 'descEn', 'kind', 'st', 'color'] as const) {
      setField(k, String(v[k] ?? ''));
    }
    const en = form.querySelector('details');
    if (en) en.open = !!(it?.titleEn || it?.descEn || it?.whenEn);
    if (formTitle) formTitle.textContent = it ? S.formEdit : S.formAdd;
    if (formSubmit) formSubmit.textContent = it ? S.fSave : S.fSubmit;
    if (moveBox) moveBox.hidden = !it;
    openDialog(itemDialog);
    setTimeout(() => (form.elements.namedItem('title') as HTMLInputElement | null)?.focus(), 50);
  }

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const item = Object.fromEntries(fd.entries()) as Record<string, string>;
    item.code = (item.code || '').toUpperCase();
    const btn = formSubmit as HTMLButtonElement | null;
    if (btn) btn.disabled = true;
    const ok = await send({ op: 'put', item }, S.saved);
    if (btn) btn.disabled = false;
    if (ok && itemDialog) closeDialog(itemDialog);
  });

  moveBox?.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-move]');
    const id = (form?.elements.namedItem('id') as HTMLInputElement | null)?.value;
    if (!b || !id) return;
    send({ op: 'move', id, dir: Number(b.dataset.move) }, S.saved);
  });

  grid.addEventListener('click', (e) => {
    if (!editing) return;
    const b = (e.target as Element).closest<HTMLElement>('[data-act]');
    if (!b) return;
    const it = items.find((x) => x.id === b.dataset.id);
    if (b.dataset.act === 'add') return openForm();
    if (!it) return;
    if (b.dataset.act === 'edit') return openForm(it);
    if (b.dataset.act === 'del' && window.confirm(`${S.confirmDel}: ${it.code}?`)) send({ op: 'del', id: it.id }, S.removed);
  });

  // ---------- Режим правки ----------
  const editBtn = document.getElementById('wl-edit');
  const keyDialog = document.getElementById('wl-key-dialog') as HTMLDialogElement | null;
  const keyForm = document.getElementById('wl-key-form') as HTMLFormElement | null;
  const keyInput = document.getElementById('wl-key') as HTMLInputElement | null;
  bindDialog(keyDialog);

  function setEditing(on: boolean) {
    editing = on;
    editBtn?.setAttribute('aria-pressed', String(on));
    root!.classList.toggle('is-editing', on);
    const label = editBtn?.querySelector('span');
    if (label) label.textContent = on ? S.editOn : S.edit;
    render();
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

  // Свежий список (HTML мог закэшироваться на полминуты)
  fetch('/api/wishlist')
    .then((r) => (r.ok ? (r.json() as Promise<{ items?: WishItem[] }>) : null))
    .then((j) => {
      if (!j?.items || JSON.stringify(j.items) === JSON.stringify(items)) return;
      items = j.items;
      render();
    })
    .catch(() => {});
}
