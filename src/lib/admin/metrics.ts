// Метрики: свои счётчики из D1 и, если настроено, Cloudflare Web Analytics.
// Для Web Analytics нужны (npx wrangler secret put ...):
//   CF_API_TOKEN  - токен с правом Account Analytics: Read
//   CF_ACCOUNT_ID - id аккаунта (в адресе дашборда)
//   CF_SITE_TAG   - site tag сайта в Web Analytics (Web Analytics -> murkas.net -> Manage site -> в сниппете "token")
import { env } from 'cloudflare:workers';

const vars = env as unknown as Record<string, string | undefined>;

export type Period = '7d' | '30d' | '90d' | 'all';
export const PERIODS: { key: Period; label: string; days: number }[] = [
  { key: '7d', label: '7 дней', days: 7 },
  { key: '30d', label: '30 дней', days: 30 },
  { key: '90d', label: '90 дней', days: 90 },
  { key: 'all', label: 'Всё время', days: 0 },
];

export type Bucket = { key: string; label: string; from: string; to: string };
export type Series = { key: string; label: string; values: number[]; total: number; prev: number | null };

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 864e5);
const MON = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

/** Окно графика: дни для 7/30/90, месяцы для «всего времени». off = на сколько окон назад */
export function buckets(p: Period, off: number, first: string | null): Bucket[] {
  const today = new Date(`${iso(new Date())}T00:00:00Z`);
  if (p === 'all') {
    const start = first ? new Date(`${first.slice(0, 7)}-01T00:00:00Z`) : new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    const out: Bucket[] = [];
    for (let d = start; d <= today; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
      const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
      out.push({ key: iso(d).slice(0, 7), label: `${MON[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`, from: iso(d), to: iso(addDays(next, -1)) });
    }
    return out.slice(-36);
  }
  const days = PERIODS.find((x) => x.key === p)!.days;
  const end = addDays(today, -off * days);
  return [...Array(days)].map((_, i) => {
    const d = addDays(end, i - days + 1);
    return { key: iso(d), label: `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`, from: iso(d), to: iso(d) };
  });
}

/** Сумма по корзинам из строк (day, n) */
function fill(b: Bucket[], rows: { day: string; n: number }[]) {
  return b.map((x) => rows.filter((r) => r.day >= x.from && r.day <= x.to).reduce((a, r) => a + r.n, 0));
}

export async function ownSeries(b: Bucket[]) {
  const from = b[0].from;
  const to = b[b.length - 1].to;
  const span = Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1;
  const pFrom = iso(addDays(new Date(`${from}T00:00:00Z`), -span));
  const q = (sql: string) => env.DB.prepare(sql).bind(pFrom, to);
  const [clicks, views, uploads, posts, out, deep] = await env.DB.batch([
    q(`SELECT date(at) AS day, count(*) AS n FROM link_clicks WHERE date(at) BETWEEN ? AND ? GROUP BY day`),
    q(`SELECT day, sum(n) AS n FROM post_views WHERE day BETWEEN ? AND ? GROUP BY day`),
    q(`SELECT date(uploaded_at) AS day, count(*) AS n FROM media WHERE status != 'uploading' AND date(uploaded_at) BETWEEN ? AND ? GROUP BY day`),
    q(`SELECT date(published_at) AS day, count(*) AS n FROM posts WHERE published_at IS NOT NULL AND date(published_at) BETWEEN ? AND ? GROUP BY day`),
    q(`SELECT day, sum(n) AS n FROM site_hits WHERE kind = 'out' AND day BETWEEN ? AND ? GROUP BY day`),
    q(`SELECT day, sum(n) AS n FROM site_hits WHERE kind = 'deep' AND day BETWEEN ? AND ? GROUP BY day`),
  ]);
  const mk = (key: string, label: string, rows: unknown[]): Series => {
    const r = rows as { day: string; n: number }[];
    const values = fill(b, r);
    const prev = r.filter((x) => x.day < from).reduce((a, x) => a + x.n, 0);
    return { key, label, values, total: values.reduce((a, n) => a + n, 0), prev };
  };
  return [
    mk('views', 'Просмотры постов', views.results),
    mk('clicks', 'Переходы по ссылкам', clicks.results),
    mk('uploads', 'Присланные фото и арты', uploads.results),
    mk('posts', 'Новые посты', posts.results),
    mk('out', 'Переходы в соцсети', out.results),
    mk('deep', 'Визиты с 2+ страницами', deep.results),
  ];
}

/** Самая ранняя дата, с которой есть данные (для «всего времени») */
export async function firstDay() {
  return env.DB.prepare(
    `SELECT min(d) AS d FROM (SELECT min(day) AS d FROM site_hits UNION ALL SELECT min(date(at)) AS d FROM link_clicks UNION ALL SELECT min(day) FROM post_views
     UNION ALL SELECT min(date(uploaded_at)) FROM media UNION ALL SELECT min(date(published_at)) FROM posts)`,
  ).first<string>('d');
}

export async function tops(from: string, to: string) {
  const [links, posts, countries, refs] = await env.DB.batch([
    env.DB.prepare(`SELECT l.id, l.title, count(*) AS n FROM link_clicks c JOIN links l ON l.id = c.link_id WHERE date(c.at) BETWEEN ? AND ? GROUP BY l.id ORDER BY n DESC LIMIT 8`).bind(from, to),
    env.DB.prepare(`SELECT p.id, coalesce(p.text_ru, p.text_en, '') AS text, sum(v.n) AS n FROM post_views v JOIN posts p ON p.id = v.post_id WHERE v.day BETWEEN ? AND ? GROUP BY p.id ORDER BY n DESC LIMIT 8`).bind(from, to),
    env.DB.prepare(`SELECT country AS k, count(*) AS n FROM link_clicks WHERE date(at) BETWEEN ? AND ? GROUP BY country ORDER BY n DESC LIMIT 8`).bind(from, to),
    env.DB.prepare(`SELECT referer AS k, count(*) AS n FROM link_clicks WHERE date(at) BETWEEN ? AND ? GROUP BY referer ORDER BY n DESC LIMIT 8`).bind(from, to),
  ]);
  return {
    links: links.results as { id: string; title: string | null; n: number }[],
    posts: posts.results as { id: string; text: string; n: number }[],
    countries: countries.results as { k: string | null; n: number }[],
    refs: refs.results as { k: string | null; n: number }[],
  };
}

// ---------- Cloudflare Web Analytics ----------

export const cfConfigured = () => !!(vars.CF_API_TOKEN && vars.CF_ACCOUNT_ID && vars.CF_SITE_TAG);

async function gql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const res = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: { authorization: `Bearer ${vars.CF_API_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const j = (await res.json()) as { data?: T; errors?: { message: string }[] | null };
  if (j.errors?.length) throw new Error(j.errors[0].message);
  if (!j.data) throw new Error(`Cloudflare ${res.status}`);
  return j.data;
}

type Group = { count: number; sum: { visits: number }; dimensions: Record<string, string> };

/** Визиты и просмотры страниц по дням + топы. Cloudflare хранит эти данные около 6 месяцев */
export async function cfAnalytics(from: string, to: string) {
  const q = `query($a: string!, $f: AccountRumPageloadEventsAdaptiveGroupsFilter_InputObject!) {
    viewer { accounts(filter: { accountTag: $a }) {
      days: rumPageloadEventsAdaptiveGroups(limit: 1000, filter: $f, orderBy: [date_ASC]) { count sum { visits } dimensions { date } }
      paths: rumPageloadEventsAdaptiveGroups(limit: 10, filter: $f, orderBy: [count_DESC]) { count sum { visits } dimensions { requestPath } }
      countries: rumPageloadEventsAdaptiveGroups(limit: 8, filter: $f, orderBy: [sum_visits_DESC]) { count sum { visits } dimensions { countryName } }
      refs: rumPageloadEventsAdaptiveGroups(limit: 8, filter: $f, orderBy: [sum_visits_DESC]) { count sum { visits } dimensions { refererHost } }
    } } }`;
  // старше ~6 месяцев данных нет, а запрос с такой датой падает
  const min = iso(addDays(new Date(), -180));
  const f = { AND: [{ date_geq: from < min ? min : from, date_leq: to }, { siteTag: vars.CF_SITE_TAG }, { bot: 0 }] };
  const d = await gql<{ viewer: { accounts: { days: Group[]; paths: Group[]; countries: Group[]; refs: Group[] }[] } }>(q, { a: vars.CF_ACCOUNT_ID, f });
  const a = d.viewer.accounts[0];
  return {
    days: a.days.map((g) => ({ day: g.dimensions.date, views: g.count, visits: g.sum.visits })),
    paths: a.paths.map((g) => ({ k: g.dimensions.requestPath, n: g.count })),
    countries: a.countries.map((g) => ({ k: g.dimensions.countryName, n: g.sum.visits })),
    refs: a.refs.map((g) => ({ k: g.dimensions.refererHost || 'напрямую', n: g.sum.visits })),
  };
}

export function cfSeries(b: Bucket[], days: { day: string; views: number; visits: number }[]): Series[] {
  const v = fill(b, days.map((d) => ({ day: d.day, n: d.visits })));
  const p = fill(b, days.map((d) => ({ day: d.day, n: d.views })));
  return [
    { key: 'visits', label: 'Визиты', values: v, total: v.reduce((a, n) => a + n, 0), prev: null },
    { key: 'pageviews', label: 'Просмотры страниц', values: p, total: p.reduce((a, n) => a + n, 0), prev: null },
  ];
}

/** Дополнительные срезы Web Analytics. Каждый запрос отдельно: если Cloudflare не знает поле, падает только он */
export async function cfExtra(from: string, to: string) {
  const min = iso(addDays(new Date(), -180));
  const f = { AND: [{ date_geq: from < min ? min : from, date_leq: to }, { siteTag: vars.CF_SITE_TAG }, { bot: 0 }] };
  const one = async <K extends string>(dim: K, extra: Record<string, unknown> = {}, limit = 6) => {
    try {
      const q = `query($a: string!, $f: AccountRumPageloadEventsAdaptiveGroupsFilter_InputObject!) {
        viewer { accounts(filter: { accountTag: $a }) { g: rumPageloadEventsAdaptiveGroups(limit: ${limit}, filter: $f, orderBy: [sum_visits_DESC]) { count sum { visits } dimensions { ${dim} } } } } }`;
      const d = await gql<{ viewer: { accounts: { g: Group[] }[] } }>(q, { a: vars.CF_ACCOUNT_ID, f: { AND: [...f.AND, extra] } });
      return d.viewer.accounts[0].g.map((g) => ({ k: g.dimensions[dim], n: g.sum.visits, views: g.count }));
    } catch {
      return null;
    }
  };
  const [devices, portfolio] = await Promise.all([one('deviceType'), one('date', { requestPath_like: '/portfolio%' }, 1000)]);
  return { devices, portfolio: portfolio ? portfolio.reduce((a, x) => a + x.n, 0) : null };
}

/** Дни, когда выходили посты (для точек под графиком и подсказки) */
export async function postDays(from: string, to: string) {
  const { results } = await env.DB.prepare(
    `SELECT date(published_at) AS day, coalesce(text_ru, text_en, '') AS text FROM posts WHERE published_at IS NOT NULL AND date(published_at) BETWEEN ? AND ? ORDER BY published_at`,
  ).bind(from, to).all<{ day: string; text: string }>();
  return results;
}

/** Посты за период: просмотры на сайте и переходы по их ссылкам go/ */
export async function postTable(from: string, to: string) {
  const { results } = await env.DB.prepare(
    `SELECT p.id, coalesce(p.text_ru, p.text_en, '') AS text, coalesce(p.tg_views, 0) AS tg,
       coalesce((SELECT sum(n) FROM post_views v WHERE v.post_id = p.id AND v.day BETWEEN ?1 AND ?2), 0) AS site,
       coalesce((SELECT count(*) FROM link_clicks c JOIN links l ON l.id = c.link_id WHERE l.post_id = p.id AND date(c.at) BETWEEN ?1 AND ?2), 0) AS clicks
     FROM posts p WHERE p.published_at IS NOT NULL ORDER BY site + clicks + tg DESC, p.published_at DESC LIMIT 8`,
  ).bind(from, to).all<{ id: string; text: string; tg: number; site: number; clicks: number }>();
  return results.filter((r) => r.site || r.clicks || r.tg);
}

/** Свои счётчики сайта (api/hit): переходы в соцсети по платформам и визиты с 2+ страницами */
export async function siteHits(from: string, to: string) {
  const { results } = await env.DB.prepare(`SELECT kind, target, day, sum(n) AS n FROM site_hits WHERE day BETWEEN ? AND ? GROUP BY kind, target, day`)
    .bind(from, to).all<{ kind: string; target: string; day: string; n: number }>();
  const out = new Map<string, number>();
  let deep = 0;
  for (const r of results) {
    if (r.kind === 'deep') deep += r.n;
    else out.set(r.target, (out.get(r.target) ?? 0) + r.n);
  }
  const outByDay = (day: string) => results.filter((r) => r.kind === 'out' && r.day === day).reduce((a, r) => a + r.n, 0);
  return { deep, out: [...out].map(([k, n]) => ({ k, n })).sort((a, b) => b.n - a.n), outTotal: [...out.values()].reduce((a, n) => a + n, 0), outByDay, rows: results };
}
