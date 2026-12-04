// Страница «Где я был»: карта стран (Leaflet + TopoJSON), список по частям света,
// фильтры и правка отметок. Ключ общий с /ikea и хранится там же в localStorage.
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import { openDialog, closeDialog, bindDialog } from './dialog';
import { showSnackbar } from './snackbar';

type Country = { a: string; r: string; s: 0 | 1; ll: [number, number]; p?: 1 };
type Mark = 'v' | 'l' | 'w';
type Data = {
  lang: 'ru' | 'en';
  countries: Country[];
  marks: Record<string, Mark>;
  sovereign: number;
  strings: Record<string, string> & { regionNames: Record<string, string>; countryForms: string[] };
};
type Filter = 'all' | Mark | 'n';

const KEY_STORAGE = 'murkas-ikea-key';
const REGIONS = ['Europe', 'Asia', 'Americas', 'Africa', 'Oceania'];
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const keyStore = {
  get: () => { try { return localStorage.getItem(KEY_STORAGE); } catch { return null; } },
  set: (v: string) => { try { localStorage.setItem(KEY_STORAGE, v); } catch { /* приватный режим */ } },
  del: () => { try { localStorage.removeItem(KEY_STORAGE); } catch { /* приватный режим */ } },
};

export function initCountries() {
  const dataEl = document.getElementById('ct-data');
  const mapEl = document.getElementById('ct-map');
  const listEl = document.getElementById('ct-list');
  if (!dataEl || !mapEl || !listEl) return;

  const { lang, countries, marks, sovereign, strings: S } = JSON.parse(dataEl.textContent || '{}') as Data;
  const byCode = new Map(countries.map((c) => [c.a, c]));
  const root = document.documentElement;
  const reduce = () => root.dataset.motion === 'reduce';

  let regionNames: Intl.DisplayNames | null = null;
  try { regionNames = new Intl.DisplayNames([lang], { type: 'region' }); } catch { /* старый браузер */ }
  const nameOf = (a: string) => {
    try { return regionNames?.of(a) ?? a; } catch { return a; }
  };
  // Искать можно и по-английски, даже на русской версии
  let enNames: Intl.DisplayNames | null = null;
  try { enNames = new Intl.DisplayNames(['en'], { type: 'region' }); } catch { /* старый браузер */ }
  const enName = (a: string) => {
    try { return enNames?.of(a) ?? ''; } catch { return ''; }
  };
  const collator = new Intl.Collator(lang);
  const plural = (n: number) => {
    const [one, few, many] = S.countryForms;
    if (lang !== 'ru') return n === 1 ? one : few;
    const a = n % 10, b = n % 100;
    return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 10 || b >= 20) ? few : many;
  };
  const markLabel = (m: Mark) => (m === 'v' ? S.been : m === 'l' ? S.lived : S.want);

  let filter: Filter = 'all';
  let query = '';
  let editing = false;
  let key = keyStore.get();

  // ---------- Карта ----------
  const css = (v: string) => getComputedStyle(root).getPropertyValue(v).trim();
  let colors: Record<string, string> = {};
  const readColors = () => {
    colors = {
      v: css('--ct-v'),
      l: css('--ct-l'),
      w: css('--ct-w'),
      none: css('--md-surface-container-highest'),
      line: css('--md-surface'),
      hover: css('--md-on-surface'),
    };
  };
  readColors();

  const map = L.map(mapEl, {
    center: [35, 15],
    zoom: 2,
    minZoom: 1.5,
    maxZoom: 7,
    zoomSnap: 0.5,
    wheelPxPerZoomLevel: 90,
    worldCopyJump: false,
    maxBounds: [[-62, -200], [86, 200]],
    maxBoundsViscosity: 0.8,
    preferCanvas: true,
    attributionControl: false,
  });

  const renderer = L.canvas({ padding: 0.3 });
  const shapes = new Map<string, L.Path[]>();

  const styleFor = (a: string): L.PathOptions => {
    const m = marks[a];
    return {
      fillColor: m ? colors[m] : colors.none,
      fillOpacity: m ? 0.95 : 1,
      color: colors.line,
      weight: 0.8,
    };
  };
  const pointStyle = (a: string): L.CircleMarkerOptions => ({
    ...styleFor(a),
    radius: marks[a] ? 5 : 3.5,
    color: marks[a] ? colors.line : colors.hover,
    weight: marks[a] ? 1.5 : 0.5,
    fillColor: marks[a] ? colors[marks[a]] : colors.none,
  });

  function popupHtml(a: string) {
    const c = byCode.get(a)!;
    const m = marks[a];
    const badges = [
      m ? `<span class="ik-badge ct-badge--${m}">${esc(markLabel(m))}</span>` : '',
      c.s ? '' : `<span class="ik-badge">${esc(S.territory)}</span>`,
    ].join('');
    return `<div class="ik-pop">
      <b class="ik-pop__name">${esc(nameOf(a))}</b>
      <span class="ik-pop__meta">${esc(S.regionNames[c.r] ?? c.r)}</span>
      ${badges ? `<span class="ik-pop__badges">${badges}</span>` : ''}
      ${editing ? `<div class="ik-pop__edit">${editControls(a)}</div>` : ''}
    </div>`;
  }

  function bindShape(a: string, layer: L.Path) {
    const list = shapes.get(a) ?? [];
    list.push(layer);
    shapes.set(a, list);
    layer.bindPopup(() => popupHtml(a), { className: 'ik-popup', minWidth: 250, maxWidth: 300, autoPanPaddingTopLeft: [64, 24], autoPanPaddingBottomRight: [24, 24] });
    layer.bindTooltip(() => nameOf(a), { sticky: true, direction: 'top', offset: [0, -8], className: 'ik-tip' });
    layer.on('mouseover', () => shapes.get(a)?.forEach((l) => l.setStyle({ weight: 2, color: colors.hover })));
    layer.on('mouseout', () => restyle(a));
  }

  function restyle(a: string) {
    for (const l of shapes.get(a) ?? []) {
      if (l instanceof L.CircleMarker) l.setStyle(pointStyle(a));
      else l.setStyle(styleFor(a));
      if (l.isPopupOpen()) l.setPopupContent(popupHtml(a));
    }
  }
  const restyleAll = () => countries.forEach((c) => restyle(c.a));

  fetch('/data/world.json')
    .then((r) => r.json() as Promise<Topology>)
    .then((topo) => {
      const obj = Object.values(topo.objects)[0] as GeometryCollection<{ a: string }>;
      const geo = feature(topo, obj);
      // Россия, Фиджи и др. пересекают 180-й меридиан: без этого через всю карту идут полосы
      const unwrap = (ring: number[][]) => {
        for (let i = 1; i < ring.length; i++) {
          const d = ring[i][0] - ring[i - 1][0];
          if (d > 180) ring[i][0] -= 360;
          else if (d < -180) ring[i][0] += 360;
        }
        // Если кольцо целиком уехало за -180, возвращаем его обратно
        const min = Math.min(...ring.map((p) => p[0]));
        if (min < -180) ring.forEach((p) => (p[0] += 360));
      };
      for (const f of geo.features) {
        const g = f.geometry;
        if (g.type === 'Polygon') g.coordinates.forEach(unwrap);
        else if (g.type === 'MultiPolygon') g.coordinates.forEach((poly) => poly.forEach(unwrap));
      }
      L.geoJSON(geo, {
        renderer,
        style: (f) => styleFor(f?.properties?.a ?? ''),
        onEachFeature: (f, layer) => {
          const a = f.properties?.a;
          if (a && byCode.has(a)) bindShape(a, layer as L.Path);
        },
      } as L.GeoJSONOptions).addTo(map);
      // Маленькие страны без контура (Тувалу, Гибралтар и т.п.) - точками
      for (const c of countries) {
        if (!c.p) continue;
        const dot = L.circleMarker(c.ll, { renderer, ...pointStyle(c.a) }).addTo(map);
        bindShape(c.a, dot);
      }
    })
    .catch((err) => console.error('world.json', err));

  new MutationObserver(() => {
    readColors();
    restyleAll();
  }).observe(root, { attributes: true, attributeFilter: ['data-mode', 'data-theme'] });

  // ---------- Список ----------
  const matches = (c: Country) => {
    const m = marks[c.a];
    if (filter === 'n' && m) return false;
    if (filter !== 'all' && filter !== 'n' && m !== filter) return false;
    if (query) {
      const hay = `${nameOf(c.a)} ${enName(c.a)} ${c.a}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  };

  function editControls(a: string) {
    const m = marks[a];
    const btn = (k: Mark) => `<button type="button" data-act="${k}" data-a="${a}" aria-pressed="${m === k}">${esc(markLabel(k))}</button>`;
    return `<span class="ik-seg ct-seg" role="group">${btn('v')}${btn('l')}${btn('w')}<button type="button" data-act="clear" data-a="${a}" aria-label="${esc(S.clear)}" ${m ? '' : 'disabled'}>×</button></span>`;
  }

  const rowHtml = (c: Country) => {
    const m = marks[c.a];
    return `<li class="ik-row${m ? ` ct-row--${m}` : ''}" data-a="${c.a}">
      <button type="button" class="ik-row__main" data-act="show" data-a="${c.a}" title="${esc(S.show)}">
        <i class="dot ${m ? `dot--${m} ct-dot--${m}` : 'dot--none'}" aria-hidden="true"></i>
        <span class="ik-row__text"><span class="md-title-medium">${esc(nameOf(c.a))}</span></span>
      </button>
      <span class="ik-row__side">
        ${c.s ? '' : `<span class="ik-badge">${esc(S.territory)}</span>`}
        ${editing ? editControls(c.a) : m ? `<span class="ik-badge ct-badge--${m}">${esc(markLabel(m))}</span>` : ''}
      </span>
    </li>`;
  };

  const countHtml = (r: string) => {
    const inRegion = countries.filter((c) => c.r === r && c.s);
    const b = inRegion.filter((c) => marks[c.a] === 'v' || marks[c.a] === 'l').length;
    return `${b > 0 ? `<b>${b}</b> / ` : ''}${inRegion.length} ${esc(plural(inRegion.length))}`;
  };

  const openRegions = new Set<string>(Object.keys(marks).map((a) => byCode.get(a)?.r).filter((r): r is string => !!r));

  function renderList() {
    const forceOpen = !!(query || filter !== 'all');
    const html = REGIONS.map((r) => {
      const list = countries.filter((c) => c.r === r && matches(c)).sort((x, y) => collator.compare(nameOf(x.a), nameOf(y.a)));
      if (!list.length) return '';
      return `<details class="ik-country" data-r="${r}" ${forceOpen || openRegions.has(r) ? 'open' : ''}>
        <summary>
          <span class="md-title-large ik-country__name">${esc(S.regionNames[r] ?? r)}</span>
          <span class="md-body-medium muted ik-country__count">${countHtml(r)}</span>
          <span class="ik-chev" aria-hidden="true"></span>
        </summary>
        <ul class="ct-grid">${list.map(rowHtml).join('')}</ul>
      </details>`;
    }).join('');
    listEl!.innerHTML = html || `<p class="empty md-body-large muted">${esc(S.empty)}</p>`;
  }

  listEl.addEventListener('toggle', (e) => {
    const d = e.target as HTMLDetailsElement;
    if (!d.dataset?.r) return;
    if (d.open) openRegions.add(d.dataset.r);
    else openRegions.delete(d.dataset.r);
  }, true);

  // ---------- Счётчики ----------
  const setText = (id: string, v: number) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
  function updateStats() {
    const vals = Object.entries(marks);
    const been = vals.filter(([a, m]) => (m === 'v' || m === 'l') && byCode.get(a)?.s).length;
    setText('ct-n-been', been);
    setText('ct-n-regions', new Set(vals.filter(([, m]) => m !== 'w').map(([a]) => byCode.get(a)?.r)).size);
    setText('ct-n-lived', vals.filter(([, m]) => m === 'l').length);
    setText('ct-n-want', vals.filter(([, m]) => m === 'w').length);
    const bar = document.getElementById('ct-bar');
    if (bar) bar.style.width = `${(been / sovereign) * 100}%`;
    const c = (k: string, v: number) => { const el = document.querySelector(`#ct-filters [data-count="${k}"]`); if (el) el.textContent = String(v); };
    c('v', vals.filter(([, m]) => m === 'v').length);
    c('l', vals.filter(([, m]) => m === 'l').length);
    c('w', vals.filter(([, m]) => m === 'w').length);
    c('n', countries.length - vals.length);
  }

  // ---------- Фильтры и поиск ----------
  const filterBtns = document.querySelectorAll<HTMLButtonElement>('#ct-filters [data-f]');
  filterBtns.forEach((b) => b.addEventListener('click', () => {
    filter = b.dataset.f as Filter;
    filterBtns.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    renderList();
  }));
  let qTimer = 0;
  document.getElementById('ct-q')?.addEventListener('input', (e) => {
    clearTimeout(qTimer);
    qTimer = window.setTimeout(() => {
      query = (e.target as HTMLInputElement).value.trim().toLowerCase();
      renderList();
    }, 120);
  });

  const focusCountry = (a: string) => {
    const layers = shapes.get(a);
    if (!layers?.length) return;
    mapEl.scrollIntoView({ behavior: reduce() ? 'auto' : 'smooth', block: 'center' });
    const first = layers[0];
    if (first instanceof L.CircleMarker) map.flyTo(first.getLatLng(), 6, { duration: reduce() ? 0 : 1 });
    else {
      // Самый большой кусок страны (у Франции, США и т.п. много частей)
      const geo = (first as L.Polygon);
      let best = geo.getBounds();
      const lls = geo.getLatLngs() as L.LatLng[][][] | L.LatLng[][];
      if (Array.isArray(lls[0]) && Array.isArray((lls[0] as unknown[])[0])) {
        let area = 0;
        for (const poly of lls as L.LatLng[][][]) {
          const b = L.latLngBounds(poly[0]);
          const s = (b.getNorth() - b.getSouth()) * (b.getEast() - b.getWest());
          if (s > area) { area = s; best = b; }
        }
      }
      map.flyToBounds(best, { padding: [40, 40], maxZoom: 6, duration: reduce() ? 0 : 1 });
    }
    map.once('moveend', () => first.openPopup());
  };

  // ---------- Отметки ----------
  async function api(body: unknown) {
    return fetch('/api/countries', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
    });
  }

  function refresh(a: string) {
    const c = byCode.get(a);
    if (c) openRegions.add(c.r);
    restyle(a);
    updateStats();
    const row = listEl!.querySelector<HTMLElement>(`.ik-row[data-a="${a}"]`);
    if (row && c && matches(c)) {
      row.outerHTML = rowHtml(c);
      const count = listEl!.querySelector(`.ik-country[data-r="${c.r}"] .ik-country__count`);
      if (count) count.innerHTML = countHtml(c.r);
    } else renderList();
  }

  async function setMark(a: string, m: Mark | null) {
    const before = marks[a];
    if (m === null) delete marks[a];
    else marks[a] = m;
    refresh(a);
    try {
      const res = await api({ a, m });
      if (res.status === 401) {
        keyStore.del();
        key = null;
        setEditing(false);
        throw new Error('key');
      }
      if (!res.ok) throw new Error(String(res.status));
      showSnackbar(S.saved, { ms: 2500 });
    } catch (err) {
      if (before) marks[a] = before;
      else delete marks[a];
      refresh(a);
      showSnackbar((err as Error).message === 'key' ? S.keyBad : S.saveFail, { error: true });
    }
  }

  function onAction(e: Event) {
    const t = (e.target as Element).closest<HTMLElement>('[data-act]');
    if (!t) return;
    const a = t.dataset.a!;
    const act = t.dataset.act;
    if (!byCode.has(a)) return;
    if (act === 'show') return focusCountry(a);
    if (!editing) return;
    if (act === 'clear') return setMark(a, null);
    if ((act === 'v' || act === 'l' || act === 'w') && marks[a] !== act) return setMark(a, act);
  }
  listEl.addEventListener('click', onAction);
  // Leaflet не пускает клики из попапа дальше, поэтому слушаем сам попап
  const bound = new WeakSet<HTMLElement>();
  map.on('popupopen', (e) => {
    const el = e.popup.getElement();
    if (!el || bound.has(el)) return;
    bound.add(el);
    el.addEventListener('click', onAction);
  });

  // ---------- Режим правки ----------
  const editBtn = document.getElementById('ct-edit') as HTMLButtonElement | null;
  const dialog = document.getElementById('ct-key-dialog') as HTMLDialogElement | null;
  const keyForm = document.getElementById('ct-key-form') as HTMLFormElement | null;
  const keyInput = document.getElementById('ct-key') as HTMLInputElement | null;
  bindDialog(dialog);

  function setEditing(on: boolean) {
    editing = on;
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
      keyStore.set(v);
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
  fetch('/api/countries')
    .then((r) => (r.ok ? (r.json() as Promise<{ marks?: Record<string, Mark> }>) : null))
    .then((j) => {
      if (!j?.marks || JSON.stringify(j.marks) === JSON.stringify(marks)) return;
      for (const k of Object.keys(marks)) delete marks[k];
      Object.assign(marks, j.marks);
      restyleAll();
      updateStats();
      renderList();
    })
    .catch(() => {});

  renderList();
  requestAnimationFrame(() => map.invalidateSize());
}
