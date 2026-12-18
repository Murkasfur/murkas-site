// Перетаскивание строк мышью (и пальцем через pointer events) для порядка в списках админки.
// list - контейнер, строки внутри с data-key. После отпускания зовёт done(ключи по порядку).
export function sortable(list: HTMLElement, done: (keys: string[]) => void, handle = '[data-drag]') {
  let row: HTMLElement | null = null;
  let start = '';
  const rows = () => [...list.querySelectorAll<HTMLElement>(':scope > [data-key]')];
  list.addEventListener('pointerdown', (e) => {
    const h = (e.target as HTMLElement).closest(handle);
    if (!h || !list.contains(h)) return;
    row = h.closest<HTMLElement>('[data-key]');
    if (!row) return;
    e.preventDefault();
    start = rows().map((r) => r.dataset.key).join(',');
    row.style.opacity = '0.5';
    list.setPointerCapture(e.pointerId);
  });
  list.addEventListener('pointermove', (e) => {
    if (!row) return;
    for (const r of rows()) {
      if (r === row) continue;
      const b = r.getBoundingClientRect();
      if (e.clientY > b.top && e.clientY < b.bottom && e.clientX > b.left && e.clientX < b.right) {
        if (e.clientY > b.top + b.height / 2) r.after(row);
        else r.before(row);
        break;
      }
    }
  });
  const end = () => {
    if (!row) return;
    row.style.opacity = '';
    row = null;
    const keys = rows().map((r) => r.dataset.key!);
    if (keys.join(',') !== start) done(keys);
  };
  list.addEventListener('pointerup', end);
  list.addEventListener('pointercancel', end);
}
