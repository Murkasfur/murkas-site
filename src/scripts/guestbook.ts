// Форма гостевой книги: отправка, счётчик символов, новая запись сверху без перезагрузки, «Показать ещё».
import { showSnackbar } from './snackbar';
import { GB } from '../lib/guestbook-core';

type Turnstile = { render(el: HTMLElement, opts: Record<string, unknown>): string; reset(id: string): void };
const ts = () => (window as unknown as { turnstile?: Turnstile }).turnstile;

const form = document.querySelector<HTMLFormElement>('[data-gb-form]');
const list = document.querySelector<HTMLElement>('[data-gb-list]');

if (form && list) {
  const tr = JSON.parse(form.dataset.strings!) as Record<string, string>;
  const name = form.elements.namedItem('name') as HTMLInputElement;
  const text = form.elements.namedItem('text') as HTMLTextAreaElement;
  const send = form.querySelector<HTMLButtonElement>('[data-send]')!;
  const error = form.querySelector<HTMLElement>('[data-error]')!;
  const left = form.querySelector<HTMLElement>('[data-left]')!;
  const NAME_KEY = 'gbName';
  const to = form.querySelector<HTMLElement>('[data-gb-to]')!;
  let parent: string | null = null;
  const replyTo = (id: string | null, who = '') => {
    parent = id;
    to.hidden = !id;
    to.querySelector('[data-gb-to-text]')!.textContent = id ? tr.to.replace('{name}', who) : '';
  };
  form.querySelector('[data-gb-cancel]')!.addEventListener('click', () => replyTo(null));
  list.addEventListener('click', (e) => {
    const entry = (e.target as Element).closest('[data-gb-reply]')?.closest<HTMLElement>('[data-entry]');
    if (!entry) return;
    replyTo(entry.dataset.entry!, entry.querySelector('[data-e-name]')!.textContent!);
    // на телефоне форма выше ленты - везём к ней
    form.scrollIntoView({ block: 'nearest' });
    (name.value.trim() ? text : name).focus({ preventScroll: true });
  });

  try { name.value ||= localStorage.getItem(NAME_KEY) ?? ''; } catch { /* приватный режим */ }
  const count = () => (left.textContent = tr.left.replace('{n}', String(GB.text - text.value.length)));
  count();

  // Turnstile грузим, только когда человек начал писать: остальным он не нужен
  let token: string | null = null;
  let widget: string | null = null;
  let loading = false;
  function loadCaptcha() {
    if (loading) return;
    loading = true;
    const start = () => {
      widget = ts()!.render(form!.querySelector<HTMLElement>('[data-turnstile]')!, {
        sitekey: form!.dataset.sitekey,
        appearance: 'interaction-only',
        language: form!.dataset.lang,
        theme: document.documentElement.dataset.mode === 'dark' ? 'dark' : 'light',
        callback: (x: string) => (token = x),
        'expired-callback': () => (token = null),
        'error-callback': () => (token = null),
      });
    };
    if (ts()) return start();
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = start;
    s.onerror = () => { s.remove(); loading = false; };
    document.head.append(s);
  }
  form.addEventListener('focusin', loadCaptcha);

  const fail = (code: string) => {
    error.textContent = tr[code] ?? tr.generic;
    error.hidden = false;
  };
  form.addEventListener('input', (e) => {
    (e.target as HTMLElement).closest('.gb-field')?.classList.remove('is-invalid');
    error.hidden = true;
    count();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (send.disabled) return;
    const empty = [name, text].filter((f) => !f.value.trim());
    [name, text].forEach((f) => f.closest('.gb-field')!.classList.toggle('is-invalid', empty.includes(f)));
    if (empty.length) {
      empty[0].focus();
      return fail('fields');
    }
    error.hidden = true;
    send.disabled = true;
    const label = send.textContent;
    send.textContent = tr.sending;
    try {
      loadCaptcha();
      // обычно проверка уже прошла, пока человек писал
      for (let i = 0; i < 60 && !token; i++) await new Promise((r) => setTimeout(r, 250));
      if (!token) return fail('captcha');
      const icon = new FormData(form).get('icon');
      const res = await fetch('/api/guestbook', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: name.value, text: text.value, icon, lang: form.dataset.lang, parent, token }),
      });
      // токен одноразовый, даже если сервер отказал
      token = null;
      if (widget) ts()?.reset(widget);
      const data = (await res.json()) as { ok: boolean; error?: string; entry?: { id: string; name: string; text: string; icon: string; parent_id: string | null } };
      // комментарий, на который отвечали, успели убрать
      if (data.error === 'gone') replyTo(null);
      if (!data.ok || !data.entry) return fail(data.error ?? 'generic');
      addEntry(data.entry);
      try { localStorage.setItem(NAME_KEY, data.entry.name); } catch { /* приватный режим */ }
      text.value = '';
      replyTo(null);
      count();
      showSnackbar(tr.ok);
    } catch {
      fail('network');
    } finally {
      send.disabled = false;
      send.textContent = label;
    }
  });

  function addEntry(e: { id: string; name: string; text: string; icon: string; parent_id: string | null }) {
    const tpl = document.querySelector<HTMLTemplateElement>('[data-gb-tpl]')!;
    const el = tpl.content.querySelector<HTMLElement>('[data-entry]')!.cloneNode(true) as HTMLElement;
    el.dataset.entry = e.id;
    el.id = `g-${e.id}`;
    el.classList.add('is-new');
    el.querySelector('[data-e-name]')!.textContent = e.name;
    el.querySelector('[data-e-text]')!.textContent = e.text;
    const svg = form!.querySelector(`input[name="icon"][value="${CSS.escape(e.icon)}"]`)?.parentElement?.querySelector('svg')?.cloneNode(true) as SVGElement | undefined;
    if (svg) {
      svg.setAttribute('width', '20');
      svg.setAttribute('height', '20');
      el.querySelector('[data-e-icon]')!.append(svg);
    }
    document.querySelector('[data-empty]')?.remove();
    // свой комментарий не считаем просмотром
    seen.add(e.id);
    const replies = e.parent_id ? list!.querySelector(`[data-thread="${CSS.escape(e.parent_id)}"] [data-replies]`) : null;
    if (replies) replies.prepend(el);
    else {
      const thread = document.createElement('div');
      thread.className = 'gb-thread';
      thread.dataset.thread = e.id;
      const box = document.createElement('div');
      box.className = 'gb-replies';
      box.setAttribute('data-replies', '');
      thread.append(el, box);
      list!.prepend(thread);
    }
    el.scrollIntoView({ block: 'nearest' });
  }
}

// Лайки: один с человека, повторное нажатие убирает. Что уже лайкнуто, помнит браузер
function stored(key: string): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(key) ?? '[]')); } catch { return new Set(); }
}
function store(key: string, set: Set<string>) {
  try { localStorage.setItem(key, JSON.stringify([...set].slice(-500))); } catch { /* приватный режим */ }
}
const post = (url: string, body: unknown) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true });
const liked = stored('gbLiked');
const seen = stored('gbSeen');

document.addEventListener('click', async (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>('[data-gb-like]');
  const id = b?.closest<HTMLElement>('[data-entry]')?.dataset.entry;
  if (!b || !id || b.ariaBusy === 'true') return;
  b.ariaBusy = 'true';
  const count = b.querySelector('[data-e-likes]')!;
  const on = b.getAttribute('aria-pressed') !== 'true';
  const before = Number(count.textContent);
  const show = (v: boolean, n: number) => { b.setAttribute('aria-pressed', String(v)); count.textContent = String(n); };
  show(on, Math.max(0, before + (on ? 1 : -1)));
  try {
    const data = (await (await post('/api/guestbook/like', { id, on })).json()) as { ok: boolean; likes: number };
    if (!data.ok) throw new Error('like');
    show(on, data.likes);
    on ? liked.add(id) : liked.delete(id);
    store('gbLiked', liked);
  } catch {
    show(!on, before);
  }
  b.ariaBusy = 'false';
});

// Просмотр: комментарий хотя бы наполовину на экране; с одного браузера один раз
let queue: string[] = [];
let timer = 0;
const flush = () => {
  clearTimeout(timer);
  timer = 0;
  if (!queue.length) return;
  post('/api/guestbook/view', { ids: queue.splice(0, 50) }).catch(() => {});
  if (queue.length) flush();
};
const watcher = new IntersectionObserver((items) => {
  for (const { isIntersecting, target } of items) {
    if (!isIntersecting) continue;
    watcher.unobserve(target);
    const id = (target as HTMLElement).dataset.entry!;
    if (seen.has(id)) continue;
    seen.add(id);
    queue.push(id);
    const views = target.querySelector('[data-e-views]')!;
    views.textContent = String(Number(views.textContent) + 1);
    timer ||= window.setTimeout(flush, 1500);
  }
  store('gbSeen', seen);
}, { threshold: 0.5 });
addEventListener('pagehide', flush);

function watch(root: ParentNode) {
  for (const el of root.querySelectorAll<HTMLElement>('[data-entry]')) {
    const id = el.dataset.entry!;
    if (liked.has(id)) el.querySelector('[data-gb-like]')!.setAttribute('aria-pressed', 'true');
    watcher.observe(el);
  }
}
if (list) watch(list);

// «Показать ещё» дописывает старые записи вниз; без скрипта это обычная ссылка
document.addEventListener('click', async (e) => {
  const a = (e.target as Element).closest<HTMLAnchorElement>('[data-gb-more]');
  if (!a || !list || e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  if (a.ariaBusy === 'true') return;
  a.ariaBusy = 'true';
  try {
    const doc = new DOMParser().parseFromString(await (await fetch(a.href)).text(), 'text/html');
    // пока листали, могли прийти новые записи и сдвинуть страницы - повторы пропускаем
    const have = new Set([...list.querySelectorAll<HTMLElement>('[data-thread]')].map((x) => x.dataset.thread));
    for (const el of doc.querySelectorAll<HTMLElement>('[data-gb-list] > [data-thread]')) {
      if (have.has(el.dataset.thread)) continue;
      list.append(el);
      watch(el);
    }
    const next = doc.querySelector<HTMLAnchorElement>('[data-gb-more]');
    if (next) a.href = next.getAttribute('href')!;
    else a.remove();
  } catch {
    location.href = a.href;
  }
  a.ariaBusy = 'false';
});
