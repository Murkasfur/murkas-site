// Приёмник счётчиков из components/Hits.astro: переход в соцсеть или визит с 2+ страницами.
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { isBot } from '../../lib/posts';

export const prerender = false;

const TARGETS = new Set(['telegram', 'tiktok', 'x', 'bluesky', 'instagram', 'youtube', 'discord', 'linkedin', 'upwork', 'contra']);

export const POST: APIRoute = async ({ request }) => {
  if (isBot(request.headers.get('user-agent'))) return new Response(null, { status: 204 });
  try {
    const b = (await request.json()) as { kind?: unknown; target?: unknown };
    const kind = b.kind === 'out' || b.kind === 'deep' ? b.kind : null;
    const target = kind === 'out' && TARGETS.has(String(b.target)) ? String(b.target) : '';
    if (kind && (kind === 'deep' || target)) {
      const day = new Date().toISOString().slice(0, 10);
      await env.DB.prepare(`INSERT INTO site_hits (day, kind, target, n) VALUES (?, ?, ?, 1) ON CONFLICT (day, kind, target) DO UPDATE SET n = n + 1`)
        .bind(day, kind, target).run();
    }
  } catch {
    /* мусор - молча игнорируем */
  }
  return new Response(null, { status: 204 });
};
