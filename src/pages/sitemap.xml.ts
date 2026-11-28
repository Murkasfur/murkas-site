// Карта сайта для Google и Яндекса: GET /sitemap.xml
// Зависит от домена:
//   murkas.net            -> фурри-страницы + персонажи и образы из базы
//   portfolio.murkas.net  -> главная портфолио, проекты, цены и каждый кейс
// Каждая страница идёт в двух языках (en и /ru) со ссылками друг на друга (hreflang).
// Страницы фурри-сайта в статусе wip и весь сайт в maintenance в карту не попадают - у них noindex.
import type { APIRoute } from 'astro';
import { pages } from '../data/site';
import { defaultSettings } from '../lib/settings-core';
import { listCharacters } from '../lib/characters';
import { getPortfolio } from '../lib/portfolio';

export const prerender = false;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ruPath = (p: string) => (p === '/' ? '/ru' : `/ru${p}`);

/** Пара <url> (en и ru) с взаимными hreflang-ссылками */
function pair(origin: string, path: string) {
  const en = esc(origin + path);
  const ru = esc(origin + ruPath(path));
  const alt =
    `<xhtml:link rel="alternate" hreflang="en" href="${en}"/>` +
    `<xhtml:link rel="alternate" hreflang="ru" href="${ru}"/>` +
    `<xhtml:link rel="alternate" hreflang="x-default" href="${en}"/>`;
  return `<url><loc>${en}</loc>${alt}</url>\n<url><loc>${ru}</loc>${alt}</url>`;
}

export const GET: APIRoute = async ({ url, locals }) => {
  const settings = locals.settings ?? defaultSettings();
  const origin = url.origin;
  const onPf = url.hostname.startsWith('portfolio.');
  const live = (key: keyof typeof settings.pages) => settings.pages[key] === 'live';

  const paths: string[] = [];
  if (!settings.maintenance) {
    if (onPf) {
      // Портфолио открыто всегда (PfLayout не смотрит на статус страницы), поэтому и в карту идёт всегда
      const { projects } = await getPortfolio();
      paths.push('/', '/projects', '/pricing', ...projects.map((p) => `/${p.slug}`));
    } else {
      // Портфолио не дублируем: оно живёт на portfolio.murkas.net
      for (const p of pages) if (p.key !== 'portfolio' && live(p.key)) paths.push(p.path);
      if (live('characters') || live('fursuits')) {
        const chars = await listCharacters();
        if (live('characters')) for (const c of chars) paths.push(`/characters/${c.id}`);
        if (live('fursuits')) for (const c of chars) for (const l of c.looks) paths.push(`/fursuits/${l.id}`);
      }
    }
  }

  const body =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n` +
    paths.map((p) => pair(origin, p)).join('\n') +
    `\n</urlset>\n`;

  return new Response(body, {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' },
  });
};
