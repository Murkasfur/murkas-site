// Страница «Все ИКЕА мира»: карта (Leaflet), список по странам, фильтры
// и режим правки отметок (ключ IKEA_TOKEN хранится в localStorage этого браузера).
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { openDialog, closeDialog, bindDialog } from './dialog';
import { showSnackbar } from './snackbar';

type Store = {
  id: string; n: string; nr?: string; c: string; cr?: string; cc: string;
  la: number; lo: number; t: 'S' | 's'; o?: string; u?: string; x?: 1;
};
type Mark = { s: 'v' | 'w'; d?: string };
type Data = {
  lang: 'ru' | 'en';
  stores: Store[];
  marks: Record<string, Mark>;
  strings: Record<string, string> & { storeForms: string[] };
};
type Filter = 'all' | 'v' | 'w' | 'n' | 'x';

const KEY_STORAGE = 'murkas-ikea-key';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const store = {
  get: () => { try { return localStorage.getItem(KEY_STORAGE); } catch { return null; } },
  set: (v: string) => { try { localStorage.setItem(KEY_STORAGE, v); } catch { /* приватный режим */ } },
  del: () => { try { localStorage.removeItem(KEY_STORAGE); } catch { /* приватный режим */ } },
};

export function initIkea() {
  const dataEl = document.getElementById('ik-data');
  const mapEl = document.getElementById('ik-map');
  const listEl = document.getElementById('ik-list');
  if (!dataEl || !mapEl || !listEl) return;

  const { lang, stores, marks, strings: S } = JSON.parse(dataEl.textContent || '{}') as Data;
  const byId = new Map(stores.map((s) => [s.id, s]));
  const root = document.documentElement;

  // ---------- Названия стран и подписи ----------
  let regionNames: Intl.DisplayNames | null = null;
  try { regionNames = new Intl.DisplayNames([lang], { type: 'region' }); } catch { /* старый браузер */ }
  const countryName = (cc: string) => {
    try { return regionNames?.of(cc) ?? cc; } catch { return cc; }
  };
  const collator = new Intl.Collator(lang);
  const name = (s: Store) => (lang === 'ru' && s.nr) || s.n;
  const city = (s: Store) => (lang === 'ru' && s.cr) || s.c;
  const plural = (n: number) => {
    const [one, few, many] = S.storeForms;
    if (lang !== 'ru') return n === 1 ? one : few;
    const a = n % 10, b = n % 100;
    return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 10 || b >= 20) ? few : many;
  };
  const fmtDate = (d: string) =>
    new Date(`${d}T12:00:00`).toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-CA', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/\s?г\.$/, '');

  // ---------- Состояние ----------
  let filter: Filter = 'all';
  let query = '';
  let country = '';
  let editing = false;
  const openCountries = new Set<string>(
    Object.keys(marks).map((id) => byId.get(id)?.cc).filter((c): c is string => !!c),
  );

  // ---------- Карта ----------
  const css = (v: string) => getComputedStyle(root).getPropertyValue(v).trim();
  let colors = { v: '', w: '', n: '', x: '', ring: '' };
  const readColors = () => {
    colors = {
      v: css('--md-primary'),
      w: css('--md-secondary'),
      n: css('--md-outline'),
      x: css('--md-on-surface-variant'),
      ring: css('--md-surface'),
    };
  };
  readColors();

  const map = L.map(mapEl, {
    center: [30, 10],
    zoom: 2,
    minZoom: 2,
    maxZoom: 17,
    worldCopyJump: true,
    zoomControl: true,
    attributionControl: true,
    preferCanvas: true,
    // Колесо мыши сразу приближает карту; шаг помельче, чтобы зум был плавнее
    scrollWheelZoom: true,
    wheelPxPerZoomLevel: 90,
    zoomSnap: 0.5,
  });
  // Без флажка, который Leaflet ставит перед своим названием
  map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');

  // Тайлы OpenStreetMap (открываются и из России). Тёмная тема - CSS-фильтром в ikea.css
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);

  const renderer = L.canvas({ padding: 0.5 });
  const markers = new Map<string, L.CircleMarker>();

  const styleFor = (s: Store): L.CircleMarkerOptions => {
    const m = marks[s.id];
    if (m?.s === 'v') return { radius: 7, color: colors.ring, weight: 2, fillColor: colors.v, fillOpacity: 1, dashArray: undefined };
    if (m?.s === 'w') return { radius: 6.5, color: colors.ring, weight: 2, fillColor: colors.w, fillOpacity: 1, dashArray: undefined };
    if (s.x) return { radius: 5.5, color: colors.x, weight: 1.5, fillColor: colors.x, fillOpacity: 0.15, dashArray: '2 2' };
    return { radius: 4.5, color: colors.ring, weight: 1, fillColor: colors.n, fillOpacity: 0.7, dashArray: undefined };
  };

  const popupHtml = (s: Store) => {
    const m = marks[s.id];
    const meta = [city(s), countryName(s.cc)].filter((v, i, a) => v && a.indexOf(v) === i).join(', ');
    const badges = [
      s.x ? `<span class="ik-badge ik-badge--x">${esc(S.closedBadge)}</span>` : '',
      s.t === 's' ? `<span class="ik-badge">${esc(S.small)}</span>` : '',
      m?.s === 'v' ? `<span class="ik-badge ik-badge--v">${esc(S.visited)}${m.d ? ` · ${esc(fmtDate(m.d))}` : ''}</span>` : '',
      m?.s === 'w' ? `<span class="ik-badge ik-badge--w">${esc(S.want)}</span>` : '',
    ].join('');
    const edit = editing ? `<div class="ik-pop__edit">${editControls(s)}</div>` : '';
    const link = s.u ? `<a class="ik-pop__link" href="${esc(s.u)}" target="_blank" rel="noopener">${esc(S.site)} ↗</a>` : '';
    return `<div class="ik-pop" data-id="${esc(s.id)}">
      <b class="ik-pop__name">IKEA ${esc(name(s))}</b>
      <span class="ik-pop__meta">${esc(meta)}${s.o ? ` · ${esc(S.opened)} ${esc(s.o)}` : ''}</span>
      ${badges ? `<span class="ik-pop__badges">${badges}</span>` : ''}
      ${s.x ? `<span class="ik-pop__note">${esc(S.ruNote)}</span>` : ''}
      ${edit}${link}
    </div>`;
  };

  for (const s of stores) {
    const mk = L.circleMarker([s.la, s.lo], { renderer, ...styleFor(s) });
    mk.bindPopup(() => popupHtml(s), { className: 'ik-popup', maxWidth: 280, autoPanPadding: [24, 24] });
    mk.bindTooltip(`IKEA ${name(s)}`, { direction: 'top', offset: [0, -6], className: 'ik-tip' });
    mk.addTo(map);
    markers.set(s.id, mk);
  }

  const restyle = (s: Store) => {
    const mk = markers.get(s.id);
    if (!mk) return;
    mk.setStyle(styleFor(s));
    if (marks[s.id]) mk.bringToFront();
    if (mk.isPopupOpen()) mk.setPopupContent(popupHtml(s));
  };
  const restyleAll = () => stores.forEach(restyle);
  // Отмеченные - поверх остальных
  stores.forEach((s) => marks[s.id] && markers.get(s.id)?.bringToFront());

  // Смена светлой / тёмной темы в настройках сайта
  new MutationObserver(() => {
    readColors();
    restyleAll();
  }).observe(root, { attributes: true, attributeFilter: ['data-mode', 'data-theme'] });

  const focusStore = (s: Store) => {
    mapEl.scrollIntoView({ behavior: root.dataset.motion === 'reduce' ? 'auto' : 'smooth', block: 'center' });
    map.flyTo([s.la, s.lo], Math.max(map.getZoom(), 11), { duration: root.dataset.motion === 'reduce' ? 0 : 1.2 });
    map.once('moveend', () => markers.get(s.id)?.openPopup());
  };

  // ---------- Список ----------
  const countrySelect = document.getElementById('ik-country') as HTMLSelectElement | null;
  const allCountries = [...new Set(stores.map((s) => s.cc))].sort((a, b) => collator.compare(countryName(a), countryName(b)));
  if (countrySelect) {
    for (const cc of allCountries) {
      const o = document.createElement('option');
      o.value = cc;
      o.textContent = countryName(cc);
      countrySelect.appendChild(o);
    }
  }

  const matches = (s: Store) => {
    const m = marks[s.id];
    if (filter === 'v' && m?.s !== 'v') return false;
    if (filter === 'w' && m?.s !== 'w') return false;
    if (filter === 'n' && m?.s === 'v') return false;
    if (filter === 'x' && !s.x) return false;
    if (country && s.cc !== country) return false;
    if (query) {
      const hay = [s.n, s.nr, s.c, s.cr, countryName(s.cc), s.cc].filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  };

  function editControls(s: Store) {
    const m = marks[s.id];
    const today = new Date().toISOString().slice(0, 10);
    return `<span class="ik-seg" role="group">
        <button type="button" data-act="v" data-id="${esc(s.id)}" aria-pressed="${m?.s === 'v'}">${esc(S.visited)}</button>
        <button type="button" data-act="w" data-id="${esc(s.id)}" aria-pressed="${m?.s === 'w'}">${esc(S.want)}</button>
        <button type="button" data-act="clear" data-id="${esc(s.id)}" aria-label="${esc(S.clear)}" ${m ? '' : 'disabled'}>×</button>
      </span>
      ${m?.s === 'v' ? `<label class="ik-date"><span>${esc(S.date)}</span><input type="date" data-act="date" data-id="${esc(s.id)}" value="${esc(m.d ?? '')}" max="${today}"></label>` : ''}`;
  }

  const rowHtml = (s: Store) => {
    const m = marks[s.id];
    const status = m?.s === 'v'
      ? `<span class="ik-badge ik-badge--v">${esc(S.visited)}${m.d ? ` · ${esc(fmtDate(m.d))}` : ''}</span>`
      : m?.s === 'w' ? `<span class="ik-badge ik-badge--w">${esc(S.want)}</span>` : '';
    const meta = [city(s) !== name(s) ? city(s) : '', s.o ? `${S.opened} ${s.o}` : ''].filter(Boolean).join(' · ');
    return `<li class="ik-row${m ? ` is-${m.s}` : ''}${s.x ? ' is-x' : ''}" data-id="${esc(s.id)}">
      <button type="button" class="ik-row__main" data-act="show" data-id="${esc(s.id)}" title="${esc(S.show)}">
        <i class="dot ${m ? `dot--${m.s}` : s.x ? 'dot--x' : 'dot--n'}" aria-hidden="true"></i>
        <span class="ik-row__text">
          <span class="md-title-medium">${esc(name(s))}</span>
          ${meta ? `<span class="md-body-small muted">${esc(meta)}</span>` : ''}
        </span>
      </button>
      <span class="ik-row__side">
        ${s.x ? `<span class="ik-badge ik-badge--x">${esc(S.closedBadge)}</span>` : ''}
        ${s.t === 's' ? `<span class="ik-badge">${esc(S.small)}</span>` : ''}
        ${editing ? editControls(s) : status}
      </span>
    </li>`;
  };

  const countHtml = (cc: string) => {
    const inCountry = stores.filter((s) => s.cc === cc);
    const v = inCountry.filter((s) => marks[s.id]?.s === 'v').length;
    return `${v > 0 ? `<b>${v}</b> / ` : ''}${inCountry.length} ${esc(plural(inCountry.length))}`;
  };

  function renderList() {
    const shown = stores.filter(matches);
    const groups = new Map<string, Store[]>();
    for (const s of shown) (groups.get(s.cc) ?? groups.set(s.cc, []).get(s.cc)!).push(s);
    const forceOpen = !!(query || country || filter !== 'all');
    const html = allCountries
      .filter((cc) => groups.has(cc))
      .map((cc) => {
        const list = groups.get(cc)!.sort((a, b) => collator.compare(name(a), name(b)));
        const open = forceOpen || openCountries.has(cc);
        const isRu = cc === 'RU';
        return `<details class="ik-country${isRu ? ' ik-country--x' : ''}" data-cc="${cc}" ${open ? 'open' : ''}>
          <summary>
            <span class="ik-cc">${cc}</span>
            <span class="md-title-large ik-country__name">${esc(countryName(cc))}</span>
            <span class="md-body-medium muted ik-country__count">${countHtml(cc)}</span>
            <span class="ik-chev" aria-hidden="true"></span>
          </summary>
          ${isRu ? `<p class="md-body-small ik-country__note">${esc(S.ruNote)}</p>` : ''}
          <ul>${list.map(rowHtml).join('')}</ul>
        </details>`;
      })
      .join('');
    listEl!.innerHTML = html || `<p class="empty md-body-large muted">${esc(S.empty)}</p>`;

    // Карта показывает то же, что и список
    const ids = new Set(shown.map((s) => s.id));
    for (const [id, mk] of markers) {
      const on = ids.has(id);
      if (on && !map.hasLayer(mk)) mk.addTo(map);
      if (!on && map.hasLayer(mk)) mk.remove();
    }
  }

  listEl.addEventListener('toggle', (e) => {
    const d = e.target as HTMLDetailsElement;
    if (!d.dataset?.cc) return;
    if (d.open) openCountries.add(d.dataset.cc);
    else openCountries.delete(d.dataset.cc);
  }, true);

  // ---------- Счётчики ----------
  const setText = (id: string, v: number | string) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
  function updateStats() {
    const vis = stores.filter((s) => marks[s.id]?.s === 'v');
    const want = stores.filter((s) => marks[s.id]?.s === 'w').length;
    setText('ik-n-visited', vis.length);
    setText('ik-n-countries', new Set(vis.map((s) => s.cc)).size);
    setText('ik-n-want', want);
    const bar = document.getElementById('ik-bar');
    if (bar) bar.style.width = `${(vis.length / stores.length) * 100}%`;
    const c = (k: string, v: number) => { const el = document.querySelector(`[data-count="${k}"]`); if (el) el.textContent = String(v); };
    c('v', vis.length);
    c('w', want);
    c('n', stores.length - vis.length);
  }

  // ---------- Фильтры ----------
  const filterBtns = document.querySelectorAll<HTMLButtonElement>('#ik-filters [data-f]');
  filterBtns.forEach((b) => b.addEventListener('click', () => {
    filter = b.dataset.f as Filter;
    filterBtns.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    renderList();
    fitToShown();
  }));
  let qTimer = 0;
  document.getElementById('ik-q')?.addEventListener('input', (e) => {
    clearTimeout(qTimer);
    qTimer = window.setTimeout(() => {
      query = (e.target as HTMLInputElement).value.trim().toLowerCase();
      renderList();
    }, 120);
  });
  countrySelect?.addEventListener('change', () => {
    country = countrySelect.value;
    renderList();
    fitToShown();
  });

  function fitToShown() {
    const pts = stores.filter(matches).map((s) => L.latLng(s.la, s.lo));
    if (!pts.length) return;
    if (pts.length === 1) map.setView(pts[0], 11);
    else if (country || filter !== 'all') map.fitBounds(L.latLngBounds(pts), { padding: [32, 32], maxZoom: 11 });
    else map.setView([30, 10], 2);
  }

  // ---------- Отметки ----------
  let key = store.get();

  async function api(body: unknown) {
    const res = await fetch('/api/ikea', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
    });
    return res;
  }

  async function setMark(id: string, s: 'v' | 'w' | null, d?: string) {
    const st = byId.get(id);
    if (!st) return;
    const before = marks[id];
    // Сразу показываем, потом сохраняем; при ошибке откатываем
    if (s === null) delete marks[id];
    else marks[id] = s === 'v' ? { s, ...(d ? { d } : {}) } : { s };
    refresh(st);
    try {
      const res = await api({ id, s, d: d ?? null });
      if (res.status === 401) {
        store.del();
        key = null;
        setEditing(false);
        throw new Error('key');
      }
      if (!res.ok) throw new Error(String(res.status));
      showSnackbar(S.saved, { ms: 2500 });
    } catch (err) {
      if (before) marks[id] = before;
      else delete marks[id];
      refresh(st);
      showSnackbar((err as Error).message === 'key' ? S.keyBad : S.saveFail, { error: true });
    }
  }

  function refresh(s: Store) {
    openCountries.add(s.cc);
    restyle(s);
    updateStats();
    // Перерисовываем только строку, чтобы не сбить прокрутку и открытые страны
    const row = listEl!.querySelector<HTMLElement>(`.ik-row[data-id="${CSS.escape(s.id)}"]`);
    if (row && matches(s)) {
      row.outerHTML = rowHtml(s);
      const count = listEl!.querySelector(`.ik-country[data-cc="${s.cc}"] .ik-country__count`);
      if (count) count.innerHTML = countHtml(s.cc);
    } else renderList();
  }

  function onAction(e: Event) {
    const t = (e.target as Element).closest<HTMLElement>('[data-act]');
    if (!t) return;
    const id = t.dataset.id!;
    const act = t.dataset.act;
    const s = byId.get(id);
    if (!s) return;
    if (act === 'show' && e.type === 'click') return focusStore(s);
    if (!editing) return;
    if (act === 'date' && e.type === 'change') {
      const v = (t as HTMLInputElement).value;
      return setMark(id, 'v', v || undefined);
    }
    if (e.type !== 'click') return;
    if (act === 'clear') return setMark(id, null);
    if (act === 'v' || act === 'w') {
      if (marks[id]?.s === act) return;
      return setMark(id, act, act === 'v' ? new Date().toISOString().slice(0, 10) : undefined);
    }
  }
  listEl.addEventListener('click', onAction);
  listEl.addEventListener('change', onAction);
  // Leaflet не пускает клики из попапа дальше, поэтому слушаем сам попап
  const bound = new WeakSet<HTMLElement>();
  map.on('popupopen', (e) => {
    const el = e.popup.getElement();
    if (!el || bound.has(el)) return;
    bound.add(el);
    el.addEventListener('click', onAction);
    el.addEventListener('change', onAction);
  });

  // ---------- Режим правки ----------
  const editBtn = document.getElementById('ik-edit') as HTMLButtonElement | null;
  const dialog = document.getElementById('ik-key-dialog') as HTMLDialogElement | null;
  const keyForm = document.getElementById('ik-key-form') as HTMLFormElement | null;
  const keyInput = document.getElementById('ik-key') as HTMLInputElement | null;
  bindDialog(dialog);

  function setEditing(on: boolean) {
    editing = on;
    root.classList.toggle('ik-editing', on);
    editBtn?.setAttribute('aria-pressed', String(on));
    const label = editBtn?.querySelector('span');
    if (label) label.textContent = on ? S.editOn : S.edit;
    renderList();
    map.closePopup();
  }

  editBtn?.addEventListener('click', () => {
    if (editing) return setEditing(false);
    if (key) return setEditing(true);
    if (dialog) openDialog(dialog);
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
      const res = await api({ check: true });
      if (!res.ok) throw new Error();
      store.set(v);
      if (keyInput) keyInput.value = '';
      if (dialog) closeDialog(dialog);
      setEditing(true);
    } catch {
      key = null;
      showSnackbar(S.keyBad, { error: true });
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  // Свежие отметки (HTML мог закэшироваться на полминуты)
  fetch('/api/ikea')
    .then((r) => (r.ok ? (r.json() as Promise<{ marks?: Record<string, Mark> }>) : null))
    .then((j: { marks?: Record<string, Mark> } | null) => {
      if (!j?.marks) return;
      const same = JSON.stringify(j.marks) === JSON.stringify(marks);
      if (same) return;
      for (const k of Object.keys(marks)) delete marks[k];
      Object.assign(marks, j.marks);
      restyleAll();
      updateStats();
      renderList();
    })
    .catch(() => {});

  renderList();
  // Карта могла посчитать размер до загрузки стилей
  requestAnimationFrame(() => map.invalidateSize());
}
