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
        body: JSON.stringify({ name: name.value, text: text.value, icon, lang: form.dataset.lang, token }),
      });
      // токен одноразовый, даже если сервер отказал
      token = null;
      if (widget) ts()?.reset(widget);
      const data = (await res.json()) as { ok: boolean; error?: string; entry?: { id: string; name: string; text: string; icon: string } };
      if (!data.ok || !data.entry) return fail(data.error ?? 'generic');
      addEntry(data.entry);
      try { localStorage.setItem(NAME_KEY, data.entry.name); } catch { /* приватный режим */ }
      text.value = '';
      count();
      showSnackbar(tr.ok);
    } catch {
      fail('network');
    } finally {
      send.disabled = false;
      send.textContent = label;
    }
  });

  function addEntry(e: { id: string; name: string; text: string; icon: string }) {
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
    list!.prepend(el);
  }
}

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
    const have = new Set([...list.querySelectorAll<HTMLElement>('[data-entry]')].map((x) => x.dataset.entry));
    for (const el of doc.querySelectorAll<HTMLElement>('[data-gb-list] > [data-entry]')) if (!have.has(el.dataset.entry)) list.append(el);
    const next = doc.querySelector<HTMLAnchorElement>('[data-gb-more]');
    if (next) a.href = next.getAttribute('href')!;
    else a.remove();
  } catch {
    location.href = a.href;
  }
  a.ariaBusy = 'false';
});
