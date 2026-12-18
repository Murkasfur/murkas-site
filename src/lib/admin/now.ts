// «Сейчас» для админки: тот же расчёт, что на главной и в боте.
import { env } from 'cloudflare:workers';
import { computeNow, type NowSource } from '../now-core';
import { getWeather } from '../weather';
import { listEvents, toNowEvent } from '../../../bot/src/events';
import type { Settings } from '../settings-core';

export const SOURCE_RU: Record<NowSource, string> = {
  manual: 'вручную', event: 'ивент', sleep: 'сон', con: 'конвент', holiday: 'праздник', class: 'пары', weather: 'погода', default: 'по умолчанию',
};

export async function currentNow(s: Settings) {
  const [events, weather] = await Promise.all([listEvents(env.DB), getWeather().catch(() => null)]);
  return { now: computeNow(new Date(), events.map(toNowEvent), s, weather), weather };
}
