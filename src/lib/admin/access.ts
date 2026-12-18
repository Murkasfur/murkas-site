// Защита админки: Cloudflare Access.
// Перед /admin стоит приложение Cloudflare Access (вход по коду на почту).
// Access сам не пускает чужих, но мы ещё раз проверяем его подпись (JWT),
// чтобы админку нельзя было открыть в обход, например через *.workers.dev.
//
// Нужны две переменные (Cloudflare dashboard -> Workers -> murkas-site -> Settings -> Variables):
//   CF_ACCESS_TEAM_DOMAIN  - например murkas.cloudflareaccess.com
//   CF_ACCESS_AUD          - Application Audience (AUD) Tag приложения Access
//   ADMIN_EMAILS           - необязательно: почты через запятую, кому можно (если пусто - всем, кого пустил Access)
// Пока их нет, админка на сайте закрыта для всех (локально, в `astro dev`, открыта).
import { env } from 'cloudflare:workers';

type Jwk = JsonWebKey & { kid?: string };
type Claims = { aud?: string | string[]; email?: string; exp?: number; nbf?: number; iss?: string };

const vars = env as unknown as Record<string, string | undefined>;
let certs: { at: number; team: string; keys: Jwk[] } | null = null;

async function keysFor(team: string): Promise<Jwk[]> {
  if (certs && certs.team === team && Date.now() - certs.at < 60 * 60 * 1000) return certs.keys;
  const res = await fetch(`https://${team}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error(`access certs ${res.status}`);
  const { keys } = (await res.json()) as { keys: Jwk[] };
  certs = { at: Date.now(), team, keys };
  return keys;
}

const b64 = (s: string) => {
  const t = s.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(t + '='.repeat((4 - (t.length % 4)) % 4)), (c) => c.charCodeAt(0));
};
const part = <T>(s: string) => JSON.parse(new TextDecoder().decode(b64(s))) as T;

function tokenOf(req: Request): string | null {
  const h = req.headers.get('cf-access-jwt-assertion');
  if (h) return h;
  const m = (req.headers.get('cookie') ?? '').match(/(?:^|;\s*)CF_Authorization=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

/** Кто зашёл. null = не пускать. */
export async function verifyAccess(req: Request): Promise<{ email: string } | null> {
  const team = vars.CF_ACCESS_TEAM_DOMAIN?.trim().replace(/^https?:\/\//, '').replace(/\/$/, '');
  const aud = vars.CF_ACCESS_AUD?.trim();
  if (!team || !aud) return null;
  const token = tokenOf(req);
  if (!token) return null;
  const [h, p, s] = token.split('.');
  if (!h || !p || !s) return null;
  try {
    const header = part<{ kid?: string; alg?: string }>(h);
    if (header.alg !== 'RS256') return null;
    let key = (await keysFor(team)).find((k) => k.kid === header.kid);
    if (!key) {
      certs = null; // ключи могли смениться
      key = (await keysFor(team)).find((k) => k.kid === header.kid);
    }
    if (!key) return null;
    const pub = await crypto.subtle.importKey('jwk', key, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', pub, b64(s), new TextEncoder().encode(`${h}.${p}`));
    if (!ok) return null;
    const c = part<Claims>(p);
    const now = Date.now() / 1000;
    const auds = Array.isArray(c.aud) ? c.aud : [c.aud];
    if (!auds.includes(aud) || !c.exp || c.exp < now || (c.nbf && c.nbf > now + 60)) return null;
    if (c.iss && c.iss !== `https://${team}`) return null;
    const email = (c.email ?? '').toLowerCase();
    const allow = (vars.ADMIN_EMAILS ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
    if (allow.length && !allow.includes(email)) return null;
    return { email };
  } catch (err) {
    console.error('access check failed', err);
    return null;
  }
}

export const accessConfigured = () => Boolean(vars.CF_ACCESS_TEAM_DOMAIN && vars.CF_ACCESS_AUD);
