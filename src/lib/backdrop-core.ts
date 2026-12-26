// Сезонный фон: какая тема стоит в какой день. Без зависимостей от Cloudflare, чтобы легко проверять.
// Порядок: ручная тема из админки -> день рождения -> новогодние дни -> «Важные даты» -> День Канады -> время года.
// Если Рома сейчас на ивенте, к любой теме добавляются лапки (paws).
import type { DateIcon } from './special-dates';

export const THEMES = {
  winter: { ru: 'Зима', about: 'снежинки' },
  spring: { ru: 'Весна', about: 'цветы, клевер и лепестки' },
  summer: { ru: 'Лето', about: 'арбузные дольки, семечки и солнышки' },
  autumn: { ru: 'Осень', about: 'листья' },
  newyear: { ru: 'Новый год', about: 'снежинки, звёздочки и гирлянда' },
  valentine: { ru: 'День святого Валентина', about: 'сердечки' },
  halloween: { ru: 'Хэллоуин', about: 'привидения и огоньки' },
  canada: { ru: 'День Канады', about: 'красный салют' },
  party: { ru: 'Праздник', about: 'конфетти из фигур Material' },
} as const;
export type BackdropTheme = keyof typeof THEMES;
export const themeKeys = Object.keys(THEMES) as BackdropTheme[];
export const isTheme = (s: unknown): s is BackdropTheme => typeof s === 'string' && Object.hasOwn(THEMES, s);

export const DENSITIES = ['low', 'mid', 'high'] as const;
export type Density = (typeof DENSITIES)[number];

/** Свой ключ в KV, а не поле в `settings`: бот переписывает `settings` целиком и стёр бы незнакомое поле */
export const BACKDROP_KEY = 'backdrop';
export type BackdropSettings = {
  mode: 'auto' | 'off' | BackdropTheme;
  /** Последний день ручной темы (YYYY-MM-DD, Торонто), потом снова авто. null = пока не вернёшь */
  until: string | null;
  density: Density;
};

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
export function mergeBackdrop(raw: unknown): BackdropSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<BackdropSettings>;
  return {
    mode: r.mode === 'off' || isTheme(r.mode) ? r.mode : 'auto',
    until: typeof r.until === 'string' && ISO_DAY.test(r.until) ? r.until : null,
    density: DENSITIES.includes(r.density as Density) ? (r.density as Density) : 'mid',
  };
}

export type DateRow = { month: number; day: number | null; icon: string };

/** Иконка важной даты -> тема и за сколько дней до даты она включается */
const BY_ICON: Record<DateIcon, [BackdropTheme, number]> = {
  cake: ['party', 0],
  celebration: ['party', 0],
  star: ['party', 0],
  favorite: ['valentine', 2],
  dark_mode: ['halloween', 7],
  park: ['newyear', 10],
};

const DAY = 864e5;
/** Сколько дней от today до ближайшего наступления даты */
function daysUntil(today: string, month: number, day: number) {
  const now = Date.parse(today);
  const y = +today.slice(0, 4);
  const at = (year: number) => Date.UTC(year, month - 1, Math.min(day, new Date(Date.UTC(year, month, 0)).getUTCDate()));
  const t = at(y);
  return ((t < now ? at(y + 1) : t) - now) / DAY;
}

export function seasonOf(today: string): BackdropTheme {
  const m = +today.slice(5, 7);
  return m === 12 || m <= 2 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'autumn';
}

/** Тема по календарю на день today (YYYY-MM-DD) */
export function autoTheme(today: string, dates: DateRow[]): BackdropTheme {
  const near = dates
    .filter((d): d is DateRow & { day: number } => d.day != null && Object.hasOwn(BY_ICON, d.icon))
    .map((d) => {
      const [theme, lead] = BY_ICON[d.icon as DateIcon];
      return { theme, lead, icon: d.icon, left: daysUntil(today, d.month, d.day) };
    })
    .filter((d) => d.left <= d.lead)
    .sort((a, b) => a.left - b.left);
  if (near.some((d) => d.icon === 'cake')) return 'party';
  const md = today.slice(5);
  if (md >= '12-15' || md <= '01-08') return 'newyear';
  if (near.length) return near[0].theme;
  if (md === '07-01') return 'canada';
  return seasonOf(today);
}

/** Ручной режим ещё действует? */
export const manualActive = (s: BackdropSettings, today: string) => s.mode !== 'auto' && (!s.until || today <= s.until);

/** Итог на день: тема или null, если фон выключен */
export function resolveTheme(today: string, s: BackdropSettings, dates: DateRow[]): BackdropTheme | null {
  if (manualActive(s, today)) return s.mode === 'off' ? null : (s.mode as BackdropTheme);
  return autoTheme(today, dates);
}

/** Отрезки одинаковых тем на год вперёд - календарь в админке */
export function themeCalendar(today: string, dates: DateRow[], days = 365) {
  const out: { theme: BackdropTheme; from: string; to: string }[] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(Date.parse(today) + i * DAY).toISOString().slice(0, 10);
    const theme = autoTheme(d, dates);
    const last = out.at(-1);
    if (last?.theme === theme) last.to = d;
    else out.push({ theme, from: d, to: d });
  }
  return out;
}
