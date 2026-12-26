// Ивенты из базы D1 -> тот же формат, что использовали заглушки (EventItem),
// чтобы страницы не пришлось переписывать.
import type { EventItem, EventKind, Suit, L, Attendance } from '../data/mock';

export type EventRow = {
  id: string;
  title_ru: string;
  title_en: string | null;
  city_ru: string;
  city_en: string | null;
  start_date: string | null;
  end_date: string | null;
  approx_ru: string | null;
  approx_en: string | null;
  sort_key: string | null;
  status: Attendance;
  url: string | null;
  start_time: string | null;
  end_time: string | null;
  kind: EventKind | null;
  venue_ru: string | null;
  venue_en: string | null;
  suit: Suit | null;
  photos: number | null;
  parent_id: string | null;
};

const pair = (ru: string | null, en: string | null): L | undefined =>
  ru == null ? undefined : en && en !== ru ? { ru, en } : ru;

export const rowToEvent = (r: EventRow): EventItem => ({
  id: r.id,
  title: pair(r.title_ru, r.title_en)!,
  city: pair(r.city_ru, r.city_en)!,
  start: r.start_date,
  end: r.end_date ?? undefined,
  approx: pair(r.approx_ru, r.approx_en),
  sortKey: r.sort_key ?? undefined,
  status: r.status,
  photos: r.photos ?? undefined,
  startTime: r.start_time ?? undefined,
  endTime: r.end_time ?? undefined,
  url: r.url ?? undefined,
  kind: r.kind ?? undefined,
  venue: pair(r.venue_ru, r.venue_en),
  suit: r.suit ?? undefined,
});

/**
 * Все ивенты по дате + число опубликованных фото у каждого + до 3 превью.
 * Подивенты лежат внутри родителя (children), в общий список не попадают.
 */
export async function listEvents(db: D1Database): Promise<EventItem[]> {
  const [events, looks, previews] = await db.batch([
    db.prepare(
      // фото считаем одним проходом по media, а не отдельным подзапросом на каждый ивент:
      // раньше D1 на каждый ивент перечитывал все опубликованные фото (~10k строк за заход)
      `SELECT e.*, coalesce(p.n, 0) AS photos
       FROM events e
       LEFT JOIN (
         SELECT event_id, count(*) AS n FROM media
         WHERE kind = 'photo' AND status = 'published' AND event_id IS NOT NULL
         GROUP BY event_id
       ) p ON p.event_id = e.id
       ORDER BY coalesce(e.start_date, e.sort_key)`,
    ),
    db.prepare(
      `SELECT el.event_id, l.name_ru, l.name_en, c.name_ru AS c_ru, c.name_en AS c_en
       FROM event_looks el JOIN looks l ON l.id = el.look_id JOIN characters c ON c.id = l.character_id
       ORDER BY c.position, l.position`,
    ),
    db.prepare(
      `SELECT event_id, r2_key FROM (
         SELECT event_id, r2_key, row_number() OVER (PARTITION BY event_id ORDER BY pinned DESC, coalesce(taken_date, published_at) DESC) AS n
         FROM media WHERE kind = 'photo' AND status = 'published' AND event_id IS NOT NULL AND r2_key IS NOT NULL
       ) WHERE n <= 3`,
    ),
  ]);
  const byEvent = new Map<string, string[]>();
  for (const p of previews.results as { event_id: string; r2_key: string }[]) {
    byEvent.set(p.event_id, [...(byEvent.get(p.event_id) ?? []), `/media/${p.r2_key.split('/').pop()}?w=400`]);
  }
  // образы: «Arbyss · кигуруми»
  const lookBy = new Map<string, L[]>();
  for (const x of looks.results as { event_id: string; name_ru: string; name_en: string | null; c_ru: string; c_en: string | null }[]) {
    const ru = `${x.c_ru} · ${x.name_ru.toLowerCase()}`;
    const en = `${x.c_en ?? x.c_ru} · ${(x.name_en ?? x.name_ru).toLowerCase()}`;
    lookBy.set(x.event_id, [...(lookBy.get(x.event_id) ?? []), { ru, en }]);
  }
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
  const rows = events.results as EventRow[];
  const item = (r: EventRow): EventItem => ({ ...rowToEvent(r), previews: byEvent.get(r.id), looks: lookBy.get(r.id) });
  const kids = new Map<string, EventRow[]>();
  for (const r of rows) if (r.parent_id) kids.set(r.parent_id, [...(kids.get(r.parent_id) ?? []), r]);
  return rows.filter((r) => !r.parent_id).map((r) => {
    const parent = item(r);
    const children = (kids.get(r.id) ?? []).map(item).sort(byTime).map((k) => attended(insideParent(k, parent), today));
    return attended(children.length ? { ...parent, children } : parent, today);
  });
}

/** Город всегда родительский, даты - тоже, если у подивента своих нет */
const insideParent = (e: EventItem, p: EventItem): EventItem =>
  e.start ? { ...e, city: p.city } : { ...e, city: p.city, start: p.start, end: p.end, approx: p.approx, sortKey: p.sortKey };
// подивенты без своей даты - в конце программы
const timeKey = (e: EventItem) => `${e.start ?? '9999'} ${e.startTime ?? ''}`;
const byTime = (a: EventItem, b: EventItem) => timeKey(a).localeCompare(timeKey(b));

/** Фото ивента вместе с подивентами */
export const totalPhotos = (e: EventItem) => (e.photos ?? 0) + (e.children ?? []).reduce((n, c) => n + (c.photos ?? 0), 0);

/**
 * Плоский список для «Сейчас»: подивент со временем показывается как «Кон · Танцы».
 * Без времени он ничего не добавляет к кону, а если на кон не иду - не иду и на подивенты.
 */
export const eventsForNow = (events: EventItem[]) =>
  events.flatMap((e) => [e, ...(e.status === 'cant' || e.status === 'missed' ? [] : (e.children ?? []).filter((c) => c.startTime))]);

const GOING = new Set(['full', 'partial', 'nosuit']);

/**
 * Ивент прошёл, а статус всё ещё «Буду в…» - значит был. Показываем «Был» и считаем в статистике,
 * а в чём был - берём из прежнего статуса. В базе ничего не меняется: если не пошёл,
 * достаточно поставить в боте «Не был» / «Не смогу».
 */
function attended(e: EventItem, today: string): EventItem {
  const end = e.end ?? e.start;
  if (!end || end >= today || !GOING.has(e.status)) return e;
  return { ...e, status: 'went', suit: e.suit ?? (e.status as EventItem['suit']) };
}

/** Фото для статистики: всего опубликовано и сколько из них загрузили гости через сайт */
export async function photoStats(db: D1Database) {
  const r = await db
    .prepare(`SELECT count(*) AS total, count(batch_id) AS guests FROM media WHERE kind = 'photo' AND status = 'published'`)
    .first<{ total: number; guests: number }>();
  return { total: r?.total ?? 0, guests: r?.guests ?? 0 };
}
