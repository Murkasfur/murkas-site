// Ивенты в админке: разбор формы в черновик (тот же формат, что пишет бот).
import { parseDay, parseDate, parseUrl, type EventDraft, type EventRow, type Status, type Kind, STATUSES, KINDS } from '../../../bot/src/events';
import { str, oneOf } from './kit';

const MONTHS_RU = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Форма -> черновик ивента. Строка = текст ошибки. parent - кон, если это подивент */
export function draftFromForm(f: FormData, parent?: EventRow | null): EventDraft | string {
  const title_ru = str(f, 'title_ru', 120);
  const city_ru = parent ? parent.city_ru : str(f, 'city_ru', 120);
  if (!title_ru) return 'Нужно название';
  if (!city_ru) return 'Нужен город';
  const d: EventDraft = {
    title_ru,
    title_en: str(f, 'title_en', 120),
    city_ru,
    city_en: parent ? parent.city_en : str(f, 'city_en', 120),
    venue_ru: str(f, 'venue_ru', 160),
    venue_en: str(f, 'venue_en', 160),
    parent_id: parent?.id ?? null,
    kind: parent ? null : oneOf(str(f, 'kind', 10), KINDS.map((k) => k.key)) as Kind | null,
    status: (oneOf(str(f, 'status', 10), STATUSES.map((s) => s.key)) ?? 'full') as Status,
    url: null,
  };
  const url = str(f, 'url', 500);
  if (url) {
    const u = parseUrl(url);
    if (!u) return 'Ссылка должна начинаться с https://';
    d.url = u;
  }
  // у подивента дата необязательна: пусто = в дни кона
  if (parent && !str(f, 'dates', 60))
    return { ...d, start_date: null, end_date: null, start_time: null, end_time: null, sort_key: null, approx_ru: null, approx_en: null };
  // одно поле «Даты», как в макете: «13.02.2027 - 15.02.2027» или «20.12.2026 19:00-22:00»
  if ((parent || f.get('mode') !== 'approx') && f.has('dates')) {
    const r = parseDate(str(f, 'dates', 60) ?? '');
    if (typeof r === 'string') return r;
    if (!r.start_date) return 'Даты как 13.02.2027 или 13.02.2027 - 15.02.2027';
    return Object.assign(d, r);
  }
  if (f.get('mode') === 'approx') {
    const m = /^(\d{4})-(\d{2})$/.exec(str(f, 'month', 7) ?? '');
    if (!m || +m[2] < 1 || +m[2] > 12) return 'Выбери примерный месяц';
    const mo = +m[2];
    Object.assign(d, {
      start_date: null, end_date: null, start_time: null, end_time: null,
      sort_key: `${m[1]}-${m[2]}-01`,
      approx_ru: str(f, 'approx_ru', 60) ?? `${MONTHS_RU[mo - 1]} ${m[1]}`,
      approx_en: str(f, 'approx_en', 60) ?? `${MONTHS_EN[mo - 1]} ${m[1]}`,
    });
  } else {
    const start = parseDay(str(f, 'start_date', 10) ?? '');
    if (!start) return 'Нужна дата начала';
    const endRaw = str(f, 'end_date', 10);
    const end = endRaw ? parseDay(endRaw) : null;
    if (endRaw && !end) return 'Не понял дату конца';
    if (end && end < start) return 'Конец раньше начала';
    const st = str(f, 'start_time', 5);
    const et = str(f, 'end_time', 5);
    if ((st && !TIME.test(st)) || (et && !TIME.test(et))) return 'Время в формате ЧЧ:ММ';
    if (st && end && end !== start) return 'Время - только для однодневных ивентов';
    const endTime = st ? (et ?? `${String((+st.slice(0, 2) + 3) % 24).padStart(2, '0')}${st.slice(2)}`) : null;
    Object.assign(d, {
      start_date: start, end_date: end && end !== start ? end : null,
      start_time: st, end_time: endTime,
      sort_key: null, approx_ru: null, approx_en: null,
    });
  }
  return d;
}

export const STATUS_TONE: Record<string, string> = { full: 'is-good', partial: 'is-ok', nosuit: '', cant: 'is-bad', went: 'is-warn', missed: '' };
