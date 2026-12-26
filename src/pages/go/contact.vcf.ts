// Кнопка «Сохранить контакт» на визитке: GET /go/contact.vcf
// С короткими ссылками /go/<id> не пересекается: в их адресах нет точек.
import type { APIRoute } from 'astro';
import { cardEvent, cardLang, cardPhoto, vcard } from '../../lib/card';
import { getEvents } from '../../lib/data';
import { getSettings } from '../../lib/settings';
import { getSocials } from '../../lib/socials';
import { site } from '../../data/site';

export const prerender = false;

export const GET: APIRoute = async ({ url, request }) => {
  const settings = await getSettings();
  if (settings.maintenance) return new Response(null, { status: 302, headers: { location: '/go', 'cache-control': 'no-store' } });
  const [events, socials, photo] = await Promise.all([getEvents(), getSocials(), cardPhoto(settings.hero)]);
  const near = cardEvent(events);
  const body = vcard({ lang: cardLang(url, request), email: site.email, socials, event: near?.days === 0 ? near.event : null, photo });
  return new Response(body, {
    headers: {
      'content-type': 'text/vcard; charset=utf-8',
      // inline: iPhone сразу показывает карточку контакта, Android скачивает и предлагает открыть
      'content-disposition': 'inline; filename="murkas.vcf"',
      'cache-control': 'no-store',
    },
  });
};
