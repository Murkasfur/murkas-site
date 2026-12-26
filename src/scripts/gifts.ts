// Вишлист подарков: фильтры, бронь «Я подарю», «Скинуться», отмена и рулетка.
// Личные ключи броней лежат в localStorage: по ним этот браузер может передумать.
import { money, parsePrice, parseTelegram, type GiftState } from '../lib/gifts-core';
import { openDialog, closeDialog, bindDialog } from './dialog';
import { showSnackbar } from './snackbar';

type Gift = { id: string; name: string; price: number | null; group: boolean };
type Data = { gifts: Gift[]; T: Record<string, string> };

const STORE = 'murkas-gifts';
const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E | null;

type Mine = Record<string, string[]>;
let memory: Mine = {};
function mine(): Mine {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return memory;
  }
}
function setMine(m: Mine) {
  memory = m;
  try { localStorage.setItem(STORE, JSON.stringify(m)); } catch { /* приватный режим */ }
}

export function initGifts() {
  const raw = $('gf-data')?.textContent;
  if (!raw) return;
  const { gifts, T } = JSON.parse(raw) as Data;
  const byId = new Map(gifts.map((g) => [g.id, g]));
  const cards = [...document.querySelectorAll<HTMLElement>('#gf-grid .gf-card')];
  const fmt = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? '');
  let states: Record<string, GiftState> = {};
  let owner = false;
  let ready = false;
  let orgs: Record<string, { contact: string; me: boolean }> = {};

  const left = (g: Gift) => Math.max(0, (g.price ?? 0) - (states[g.id]?.s ?? 0));
  const taken = (g: Gift) => !!states[g.id]?.t || (g.group ? left(g) <= 0 : !!states[g.id]?.n);

  function render() {
    const my = mine();
    for (const c of cards) {
      const g = byId.get(c.dataset.id!)!;
      const isMine = !!my[g.id]?.length;
      const full = taken(g);
      c.classList.toggle('is-taken', full && !isMine);
      const badge = c.querySelector<HTMLElement>('.gf-badge--state')!;
      badge.hidden = owner || !(full || isMine);
      badge.querySelector('[data-state]')!.textContent = isMine ? T.mine : T.taken;
      const btn = c.querySelector<HTMLButtonElement>('[data-claim]')!;
      btn.hidden = owner || (isMine && (full || !g.group));
      btn.disabled = !ready || full;
      btn.textContent = full ? T.taken : g.group ? T.chip : T.give;
      c.querySelector<HTMLElement>('[data-undo]')!.hidden = owner || !isMine;
      // кто покупает, видно только тем, кто скинулся сам
      const org = c.querySelector<HTMLElement>('[data-org]');
      if (org) {
        org.hidden = owner || !isMine;
        const o = orgs[g.id];
        const text = org.querySelector<HTMLElement>('[data-org-text]')!;
        text.textContent = !o ? T.nobody : o.me ? T.youBuy : `${T.buys}:`;
        const a = org.querySelector<HTMLAnchorElement>('[data-org-link]')!;
        a.hidden = !o;
        if (o) { a.href = `https://t.me/${o.contact}`; a.textContent = `@${o.contact}`; }
        org.querySelector<HTMLElement>('[data-org-trust]')!.hidden = !o || o.me;
        org.querySelector<HTMLElement>('[data-volunteer]')!.hidden = !!o;
      }
      const raise = c.querySelector<HTMLElement>('.gf-raise');
      if (raise) {
        raise.hidden = owner;
        const s = states[g.id];
        raise.querySelector<HTMLElement>('i')!.style.width = `${Math.min(100, ((s?.s ?? 0) / (g.price || 1)) * 100)}%`;
        raise.querySelector('[data-raise]')!.textContent = s?.n ? `${fmt(T.raised, { s: money(s.s ?? 0), p: money(g.price ?? 0) })} • ${fmt(T.people, { n: String(s.n) })}` : T.none;
      }
    }
    const note = $('gf-owner');
    if (note) note.hidden = !owner;
  }

  async function load() {
    try {
      const r = await fetch('/api/gifts', { cache: 'no-store' });
      if (!r.ok) throw new Error(String(r.status));
      const j = (await r.json()) as { owner: boolean; states: Record<string, GiftState> };
      ({ owner, states } = j);
      ready = true;
      // бронь могли снять в админке: забываем ключи от подарков, которые снова свободны
      if (!owner) {
        const my = mine();
        const keep = Object.fromEntries(Object.entries(my).filter(([id]) => !byId.has(id) || states[id]));
        if (Object.keys(keep).length !== Object.keys(my).length) setMine(keep);
        const tokens = Object.entries(keep).filter(([id]) => byId.get(id)?.group).flatMap(([, t]) => t);
        const o = tokens.length ? await post({ op: 'organizers', tokens }) : null;
        orgs = o?.ok ? (o.organizers ?? {}) : {};
      }
    } catch {
      showSnackbar(T.eNet, { error: true });
    }
    render();
  }

  async function post(body: unknown): Promise<{ ok: true; token?: string; id?: string; organizers?: Record<string, { contact: string; me: boolean }> } | { ok: false; error: string }> {
    try {
      const r = await fetch('/api/gifts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      return await r.json();
    } catch {
      return { ok: false, error: 'net' };
    }
  }

  // ---------- Фильтры ----------
  let max = 0;
  let cat = '';
  // на что можно скинуться, подходит под любой бюджет
  const fits = (c: HTMLElement) => (!cat || c.dataset.cat === cat) && (!max || !!c.dataset.group || (!!c.dataset.price && Number(c.dataset.price) <= max));
  function filter() {
    let n = 0;
    for (const c of cards) {
      c.hidden = !fits(c);
      if (!c.hidden) n++;
    }
    const none = $('gf-nothing');
    if (none) none.hidden = n > 0;
    document.querySelectorAll<HTMLElement>('#gf-budget [data-max]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.max) === max)));
    document.querySelectorAll<HTMLElement>('#gf-cats [data-cat]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === cat)));
  }
  $('gf-budget')?.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-max]');
    if (b) { max = Number(b.dataset.max); filter(); }
  });
  $('gf-cats')?.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-cat]');
    if (b) { cat = b.dataset.cat!; filter(); }
  });
  $('gf-reset')?.addEventListener('click', () => { max = 0; cat = ''; filter(); });

  // ---------- Бронь ----------
  const claimDlg = $<HTMLDialogElement>('gf-claim')!;
  const thanksDlg = $<HTMLDialogElement>('gf-thanks')!;
  const undoDlg = $<HTMLDialogElement>('gf-undo')!;
  const slotDlg = $<HTMLDialogElement>('gf-roulette')!;
  [claimDlg, thanksDlg, undoDlg, slotDlg].forEach(bindDialog);
  const form = $<HTMLFormElement>('gf-claim-form')!;
  const amountEl = form.elements.namedItem('amount') as HTMLInputElement;
  const nameEl = form.elements.namedItem('name') as HTMLInputElement;
  const contactEl = form.elements.namedItem('contact') as HTMLInputElement;
  const orgDlg = $<HTMLDialogElement>('gf-org')!;
  const orgForm = $<HTMLFormElement>('gf-org-form')!;
  const orgEl = orgForm.elements.namedItem('contact') as HTMLInputElement;
  bindDialog(orgDlg);
  let current: Gift | null = null;
  let lastToken = '';

  function openClaim(g: Gift) {
    current = g;
    $('gf-claim-title')!.textContent = g.group ? T.dChip : T.dGive;
    $('gf-claim-text')!.textContent = g.group ? fmt(T.dChipText, { t: g.name, left: money(left(g)), p: money(g.price ?? 0) }) : fmt(T.dGiveText, { t: g.name });
    $('gf-amount-field')!.hidden = !g.group;
    $('gf-claim-ok')!.textContent = g.group ? T.okChip : T.ok;
    amountEl.value = '';
    // организатор один: если кто-то уже взялся, поле не показываем
    $('gf-contact-field')!.hidden = !g.group || !!states[g.id]?.o;
    contactEl.value = '';
    openDialog(claimDlg);
    (g.group ? amountEl : nameEl).focus({ preventScroll: true });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const g = current;
    if (!g) return;
    const amount = g.group ? parsePrice(amountEl.value) : null;
    if (g.group && (!amount || amount < 100)) return showSnackbar(T.eAmount, { error: true });
    if (g.group && amount! > left(g)) return showSnackbar(fmt(T.eMuch, { left: money(left(g)) }), { error: true });
    const contact = $('gf-contact-field')!.hidden ? '' : contactEl.value.trim();
    if (contact && !parseTelegram(contact)) return showSnackbar(T.eContact, { error: true });
    const ok = $<HTMLButtonElement>('gf-claim-ok')!;
    ok.disabled = true;
    const r = await post({ op: 'claim', id: g.id, name: nameEl.value, amount, contact });
    ok.disabled = false;
    if (!r.ok) {
      await load();
      const text = { taken: T.eTaken, not_found: T.eTaken, too_much: fmt(T.eMuch, { left: money(left(g)) }), bad_amount: T.eAmount, limit: T.eLimit, owner: T.owner }[r.error] ?? T.eNet;
      showSnackbar(text, { error: true });
      if (r.error === 'taken' || r.error === 'not_found' || r.error === 'owner') closeDialog(claimDlg);
      return;
    }
    lastToken = r.token!;
    const my = mine();
    my[g.id] = [...(my[g.id] ?? []), lastToken];
    setMine(my);
    closeDialog(claimDlg);
    openDialog(thanksDlg);
    void load();
  });

  // ---------- Соберу деньги (после взноса) ----------
  function openOrg(g: Gift) {
    current = g;
    $('gf-org-text')!.textContent = fmt(T.dOrgText, { t: g.name });
    orgEl.value = '';
    openDialog(orgDlg);
    orgEl.focus({ preventScroll: true });
  }
  orgForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const g = current;
    const token = g && mine()[g.id]?.[0];
    if (!g || !token) return;
    if (!parseTelegram(orgEl.value)) return showSnackbar(T.eContact, { error: true });
    const ok = $<HTMLButtonElement>('gf-org-ok')!;
    ok.disabled = true;
    const r = await post({ op: 'organize', token, contact: orgEl.value });
    ok.disabled = false;
    if (r.ok) showSnackbar(T.orgDone, { ms: 3000 });
    else showSnackbar(r.error === 'has_organizer' ? T.eHasOrg : r.error === 'not_found' ? T.eGone : T.eNet, { error: true });
    closeDialog(orgDlg);
    void load();
  });

  // ключ в части после #: она не уходит на сервер и не попадает в логи
  $('gf-copy')!.addEventListener('click', async () => {
    const link = `${location.origin}${location.pathname}#cancel=${lastToken}`;
    try {
      await navigator.clipboard.writeText(link);
      showSnackbar(T.copied, { ms: 2500 });
    } catch {
      window.prompt(T.copy, link);
    }
  });

  // ---------- Передумал ----------
  let undoTokens: string[] = [];
  const askUndo = (tokens: string[]) => { undoTokens = tokens; openDialog(undoDlg); };
  $('gf-undo-ok')!.addEventListener('click', async (e) => {
    const btn = e.currentTarget as HTMLButtonElement;
    btn.disabled = true;
    const gone: string[] = [];
    let freed = 0;
    for (const t of undoTokens) {
      const r = await post({ op: 'cancel', token: t });
      if (r.ok) freed++;
      if (r.ok || r.error === 'not_found') gone.push(t);
    }
    btn.disabled = false;
    setMine(Object.fromEntries(Object.entries(mine()).map(([id, ts]) => [id, ts.filter((t) => !gone.includes(t))] as const).filter(([, ts]) => ts.length)));
    closeDialog(undoDlg);
    if (freed) showSnackbar(T.undone, { ms: 3000 });
    else showSnackbar(gone.length ? T.eGone : T.eNet, { error: true });
    void load();
  });

  $('gf-grid')?.addEventListener('click', (e) => {
    const el = e.target as Element;
    const id = el.closest<HTMLElement>('.gf-card')?.dataset.id;
    const g = id && byId.get(id);
    if (!g) return;
    if (el.closest('[data-claim]')) openClaim(g);
    else if (el.closest('[data-volunteer]')) openOrg(g);
    else if (el.closest('[data-undo]')) askUndo(mine()[g.id] ?? []);
  });

  // ---------- Рулетка ----------
  const slot = $('gf-slot')!;
  const again = $<HTMLButtonElement>('gf-again')!;
  const take = $<HTMLButtonElement>('gf-take')!;
  let picked: Gift | null = null;
  let spin = 0;
  const calm = () => document.documentElement.dataset.motion === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pool = () => cards.filter((c) => fits(c) && !taken(byId.get(c.dataset.id!)!) && !mine()[c.dataset.id!]);

  function show(c: HTMLElement) {
    const copy = c.cloneNode(true) as HTMLElement;
    copy.hidden = false;
    slot.replaceChildren(copy);
  }
  function roll() {
    const list = pool();
    if (!list.length) {
      closeDialog(slotDlg);
      showSnackbar(T.noPick);
      return;
    }
    // «Крутить ещё» не выдаёт то же самое два раза подряд
    const fresh = list.length > 1 ? list.filter((c) => c.dataset.id !== picked?.id) : list;
    const win = fresh[Math.floor(Math.random() * fresh.length)];
    openDialog(slotDlg);
    clearTimeout(spin);
    const finish = () => {
      show(win);
      slot.classList.remove('is-spin');
      picked = byId.get(win.dataset.id!)!;
      again.disabled = take.disabled = false;
    };
    if (calm() || list.length < 2) return finish();
    again.disabled = take.disabled = true;
    slot.classList.add('is-spin');
    let i = Math.floor(Math.random() * list.length);
    const step = (delay: number) => {
      if (!slotDlg.open) return;
      if (delay > 320) return finish();
      show(list[i++ % list.length]);
      spin = window.setTimeout(() => step(delay * 1.22), delay);
    };
    step(60);
  }
  $('gf-pick')?.addEventListener('click', roll);
  again.addEventListener('click', roll);
  take.addEventListener('click', () => {
    closeDialog(slotDlg);
    if (!picked) return;
    if (owner) showSnackbar(T.owner);
    else if (ready) openClaim(picked);
  });

  void load().then(() => {
    const t = /^#cancel=([a-f0-9]{40})$/.exec(location.hash)?.[1];
    if (!t) return;
    history.replaceState(null, '', location.pathname + location.search);
    askUndo([t]);
  });
}
