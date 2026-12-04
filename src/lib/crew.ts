// Страница «Вне дома» (/crew): экипаж лежит одним JSON-массивом в KV SETTINGS (ключ `crew`).
// Пока в KV пусто, берётся стартовый список из src/data/crew.json.
// Правка на странице тем же ключом, что у ИКЕА (IKEA_TOKEN).
import { env } from 'cloudflare:workers';
import seed from '../data/crew.json';
import { cleanCrew, type CrewMember } from './crew-view';

export const CREW_KEY = 'crew';

/** fresh = читать без кэша (для записи), иначе Worker держит значение до 30 с */
export async function getCrew(fresh = false): Promise<CrewMember[]> {
  try {
    const raw = await env.SETTINGS.get(CREW_KEY, fresh ? { type: 'json' } : { type: 'json', cacheTtl: 30 });
    return cleanCrew(raw ?? seed);
  } catch (err) {
    console.error('getCrew failed', err);
    return cleanCrew(seed);
  }
}

export async function saveCrew(crew: CrewMember[]) {
  await env.SETTINGS.put(CREW_KEY, JSON.stringify(crew));
}
