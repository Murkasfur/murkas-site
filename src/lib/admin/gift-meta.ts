// Быстрое добавление в вишлист: по ссылке на товар достаём название, картинку и цену.
// Берём то, что магазины отдают для превью (Open Graph и JSON-LD). Некоторые (часто Amazon)
// ботам страницу не показывают - тогда название собирается из самой ссылки.
import { env } from 'cloudflare:workers';
import { MAX_CENTS, parsePrice, shopName } from '../gifts-core';
import { shortId, sniff } from '../media-core';

export type GiftMeta = { title: string; image: string | null; price: number | null };

const UA = 'Mozilla/5.0 (compatible; WishlistPreview/1.0)';
const MAX_HTML = 2 * 1024 * 1024;
const MAX_IMG = 10 * 1024 * 1024;

const decode = (s: string) =>
  s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(Number(n), 0x10ffff)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(Math.min(parseInt(n, 16), 0x10ffff)))
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ').trim();

/** Прочитать не больше max байт */
async function readUpTo(res: Response, max: number): Promise<Uint8Array | null> {
  const parts: Uint8Array[] = [];
  let size = 0;
  const r = res.body?.getReader();
  if (!r) return null;
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await r.cancel();
      return null;
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

type Ld = { name?: unknown; image?: unknown; offers?: unknown; '@type'?: unknown; '@graph'?: unknown };
/** Найти товар в JSON-LD, даже если он лежит внутри массива или @graph */
function findProduct(x: unknown, depth = 0): Ld | null {
  if (!x || typeof x !== 'object' || depth > 4) return null;
  if (Array.isArray(x)) {
    for (const y of x) {
      const p = findProduct(y, depth + 1);
      if (p) return p;
    }
    return null;
  }
  const o = x as Ld;
  if ([o['@type']].flat().some((t) => t === 'Product' || t === 'ProductGroup')) return o;
  return findProduct(o['@graph'], depth + 1);
}

export function parseMeta(html: string): { title: string; image: string; price: string } {
  const meta: Record<string, string> = {};
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attr = (n: string) => new RegExp(`\\b${n}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(tag)?.slice(2).find((v) => v !== undefined);
    const key = (attr('property') ?? attr('name') ?? attr('itemprop'))?.toLowerCase();
    const val = attr('content');
    if (key && val && !(key in meta)) meta[key] = decode(val);
  }
  let ld: Ld | null = null;
  for (const [, body] of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      ld ??= findProduct(JSON.parse(body));
    } catch {
      /* кривой JSON у магазина - пропускаем */
    }
  }
  const img = [ld?.image].flat()[0] as string | { url?: string } | undefined;
  const offer = [ld?.offers].flat()[0] as { price?: unknown; lowPrice?: unknown } | undefined;
  return {
    title: meta['og:title'] || (typeof ld?.name === 'string' ? decode(ld.name) : '') || decode(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? ''),
    image: meta['og:image'] || meta['og:image:url'] || (typeof img === 'string' ? img : (img?.url ?? '')) || meta['twitter:image'] || '',
    price: String(meta['product:price:amount'] || meta['og:price:amount'] || offer?.price || offer?.lowPrice || meta.price || ''),
  };
}

/** Название из адреса: /Cooling-Fan-for-Helmet/dp/B0... -> Cooling Fan for Helmet */
export function titleFromUrl(link: string): string {
  const parts = new URL(link).pathname.split('/').map((p) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return p;
    }
  });
  const best = parts.filter((p) => /[-_]/.test(p) && /\p{L}{3}/u.test(p)).sort((a, b) => b.length - a.length)[0];
  return best ? best.replace(/\.\w{2,5}$/, '').replace(/[-_+]+/g, ' ').trim() : shopName(link);
}

async function saveImage(src: string): Promise<string | null> {
  const res = await fetch(src, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(8000) });
  const bytes = res.ok ? await readUpTo(res, MAX_IMG) : null;
  const type = bytes && sniff(bytes);
  if (!bytes || !type) return null;
  const name = `${shortId(10)}.${type.ext}`;
  await env.MEDIA.put(`media/${name}`, bytes, { httpMetadata: { contentType: type.mime } });
  return name;
}

export async function fetchMeta(link: string, wantImage = true): Promise<GiftMeta> {
  const out: GiftMeta = { title: titleFromUrl(link).slice(0, 120), image: null, price: null };
  try {
    const res = await fetch(link, { headers: { 'user-agent': UA, accept: 'text/html', 'accept-language': 'en-CA,en;q=0.9,ru;q=0.8' }, signal: AbortSignal.timeout(8000) });
    if (!res.ok || !res.headers.get('content-type')?.includes('html')) return out;
    const bytes = await readUpTo(res, MAX_HTML);
    if (!bytes) return out;
    const m = parseMeta(new TextDecoder().decode(bytes));
    // страница-проверка «вы не робот» отдаёт в заголовке только имя магазина
    if (m.title && !/^(amazon\.\w+|robot check|access denied|just a moment.*|attention required.*)$/i.test(m.title)) out.title = m.title.slice(0, 120);
    // в разметке цена обычно машинная («34.990»), и только иногда как на витрине («$34.99»)
    const n = Math.round(Number(m.price) * 100);
    out.price = n > 0 && n <= MAX_CENTS ? n : parsePrice(m.price);
    if (m.image && wantImage) out.image = await saveImage(new URL(m.image, res.url || link).href).catch(() => null);
  } catch (err) {
    console.error('gift meta failed', err);
  }
  return out;
}
