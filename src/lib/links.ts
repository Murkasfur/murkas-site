// Короткие ссылки murkas.net/go/<id> и подсчёт переходов.
import { env } from 'cloudflare:workers';
import { isBot } from './posts';

export type LinkRow = { id: string; target: string; title: string | null; kind: string | null; post_id: string | null; platform: string | null; archived: number; clicks: number; created_at: string };

export const LINK_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;

const device = (ua: string) => (/ipad|tablet/i.test(ua) ? 'tablet' : /mobi|android|iphone/i.test(ua) ? 'mobile' : 'desktop');
const refHost = (r: string | null) => {
  if (!r) return null;
  try {
    return new URL(r).hostname.replace(/^www\./, '') || null;
  } catch {
    return null;
  }
};

/** Найти ссылку и посчитать переход (боты превью не считаются) */
export async function follow(id: string, req: Request): Promise<string | null> {
  const link = await env.DB.prepare(`SELECT target FROM links WHERE id = ? AND archived = 0`).bind(id).first<string>('target');
  if (!link) return null;
  const ua = req.headers.get('user-agent');
  if (!isBot(ua)) {
    const cf = (req as Request & { cf?: { country?: string } }).cf;
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO link_clicks (link_id, country, device, referer) VALUES (?, ?, ?, ?)`).bind(id, cf?.country ?? null, device(ua ?? ''), refHost(req.headers.get('referer'))),
      env.DB.prepare(`UPDATE links SET clicks = clicks + 1 WHERE id = ?`).bind(id),
    ]);
  }
  return link;
}
