// «Живые» поля портфолио: меняются в админке (/admin/portfolio) и лежат в KV `portfolio`.
// Всё остальное (проекты, кейсы, тексты) по-прежнему в src/data/portfolio.ts.
import { env } from 'cloudflare:workers';

export type PortfolioLive = {
  hiringOpen?: boolean;
  freelanceOpen?: boolean;
  status?: { en: string; ru: string };
  rateFrom?: number;
  rateTo?: number;
  launchOn?: boolean;
  launchSpots?: number;
  launchTaken?: number;
  /** /files/<имя>.pdf или null */
  cv?: string | null;
  linkedin?: string | null;
  upwork?: string | null;
  contra?: string | null;
  /** slug проектов, скрытых с сайта */
  hidden?: string[];
};

export const PF_KEY = 'portfolio';

export async function getLive(fresh = false): Promise<PortfolioLive> {
  try {
    return ((await env.SETTINGS.get(PF_KEY, fresh ? { type: 'json' } : { type: 'json', cacheTtl: 60 })) as PortfolioLive | null) ?? {};
  } catch (err) {
    console.error('portfolio live failed', err);
    return {};
  }
}
export const saveLive = (v: PortfolioLive) => env.SETTINGS.put(PF_KEY, JSON.stringify(v));

/** Ник из ссылки на профиль: https://www.linkedin.com/in/roma -> roma */
export const handleOf = (url: string) => url.replace(/\/+$/, '').split('/').pop()?.replace(/^@/, '') ?? url;
