// Для каждой страницы: подтянуть живые настройки (maintenance, статусы
// страниц, «Сейчас») и поставить короткий кэш на HTML.
// Плюс поддомен portfolio.murkas.net: его адреса тихо переписываются
// на страницы /portfolio/* этого же сайта.
import { defineMiddleware } from 'astro:middleware';
import { getSettings } from './lib/settings';
import { verifyAccess } from './lib/admin/access';

const PF_HOST = /^portfolio\./;
// Эти адреса общие для всех доменов - их не переписываем
// (в том числе файлы подтверждения Яндекс Вебмастера и Google)
const SHARED = /^\/(api|media|audio|go|files|_astro|_image|portfolio|ru\/portfolio)(\/|$)|^\/(favicon[.-]|apple-touch-icon)|^\/img\/|^\/(sitemap\.xml|robots\.txt)$|^\/(yandex_|google)[\w-]+\.html$/;

const ADMIN = /^\/(admin|api\/admin)(\/|$)/;
const notFound = () => new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

export const onRequest = defineMiddleware(async (ctx, next) => {
  const path = ctx.url.pathname;

  // Админка: только через Cloudflare Access и только на основном домене.
  // Чужим отвечаем обычным 404, будто страницы нет.
  if (ADMIN.test(path)) {
    if (PF_HOST.test(ctx.url.hostname)) return notFound();
    const who = import.meta.env.DEV ? { email: 'dev@localhost' } : await verifyAccess(ctx.request);
    if (!who) return notFound();
    if (ctx.request.method !== 'GET' && ctx.request.method !== 'HEAD') {
      const origin = ctx.request.headers.get('origin');
      if (origin && origin !== ctx.url.origin) return new Response('Bad origin', { status: 403 });
    }
    ctx.locals.admin = who;
    let res = await next();
    try {
      res.headers.set('Cache-Control', 'no-store');
    } catch {
      res = new Response(res.body, res); // у редиректов заголовки бывают только для чтения
    }
    res.headers.set('Cache-Control', 'no-store');
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    res.headers.set('X-Frame-Options', 'DENY');
    res.headers.set('Referrer-Policy', 'same-origin');
    return res;
  }

  const isApi = path.startsWith('/api/') || path.startsWith('/media/') || path.startsWith('/audio/') || path.startsWith('/go/') || path.startsWith('/files/');
  const onPf = PF_HOST.test(ctx.url.hostname);
  ctx.locals.pfBase = onPf ? '' : '/portfolio';
  if (!isApi) ctx.locals.settings = await getSettings();

  let res: Response;
  if (onPf && !SHARED.test(path)) {
    // / -> /portfolio, /projects -> /portfolio/projects, /ru/x -> /ru/portfolio/x
    const m = path.match(/^\/ru(\/.*)?$/);
    const rest = m ? (m[1] ?? '') : path === '/' ? '' : path;
    res = await next(`${m ? '/ru' : ''}/portfolio${rest}${ctx.url.search}`);
  } else {
    res = await next();
  }

  if (!isApi && !res.headers.has('Cache-Control') && res.headers.get('Content-Type')?.includes('text/html')) {
    // maintenance отдаём без кэша, чтобы сайт сразу открылся после выключения
    res.headers.set('Cache-Control', ctx.locals.settings?.maintenance ? 'no-store' : 'public, max-age=30');
  }
  return res;
});
