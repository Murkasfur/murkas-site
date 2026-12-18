// Персонажи и образы в админке: одна форма на все поля (те же, что в боте /characters).
import { env } from 'cloudflare:workers';
import {
  CHARACTER_FIELDS, LOOK_FIELDS, columnsOf, parseList, parsePalette, parsePills, parseNotes, parseTimeline, type Field,
} from '../characters-core';
import { str, file, putImage, dropImage } from './kit';

export type T = 'char' | 'look';
export const fieldsOf = (t: T) => (t === 'char' ? CHARACTER_FIELDS : LOOK_FIELDS);
export const tableOf = (t: T) => (t === 'char' ? 'characters' : 'looks');

/** Подсказка под полем, без HTML-разметки бота */
export const HINT: Partial<Record<Field['type'], string>> = {
  list: 'Один пункт на строку: русский | english',
  palette: 'Цвет на строку: Корка | Rind | #2E7D32',
  pills: 'Правило на строку: ok | Фото - можно | Photos - yes (ok, ask, no, info)',
  notes: 'Карточка на строку: Заголовок | Title | текст | text',
  timeline: 'Шаг на строку: 2023 | Реф и заказ | Ref and order',
};

const LIMIT: Partial<Record<Field['type'], number>> = { pair: 300, long: 20000 };

/** Значения всех полей из формы -> колонки. Ошибка - строкой */
export async function readFields(t: T, f: FormData, row: Record<string, unknown>): Promise<{ values: Record<string, string | null>; old: string[] } | string> {
  const out: Record<string, string | null> = {};
  const oldFiles: string[] = [];
  for (const fd of fieldsOf(t)) {
    const k = fd.key;
    if (fd.type === 'pair' || fd.type === 'long') {
      const max = LIMIT[fd.type] ?? 300;
      const ru = str(f, `${k}_ru`, max);
      const en = str(f, `${k}_en`, max);
      if (k === 'name' && !ru) return 'Имя не может быть пустым';
      out[`${k}_ru`] = ru ?? en;
      out[`${k}_en`] = en && en !== (ru ?? en) ? en : null;
    } else if (fd.type === 'link') {
      const name = str(f, `${k}_name`, 120);
      const url = str(f, `${k}_url`, 500);
      if (url && !/^https:\/\//.test(url)) return `${fd.label}: ссылка должна начинаться с https://`;
      out[k] = name ? (url ? `${name} | ${url}` : name) : null;
    } else if (fd.type === 'file') {
      const up = file(f, k);
      const cur = (row[k] as string | null) ?? null;
      if (up) {
        out[k] = await putImage(up);
        if (cur) oldFiles.push(cur);
      } else if (f.get(`${k}_clear`) === '1') {
        out[k] = null;
        if (cur) oldFiles.push(cur);
      }
    } else {
      const text = str(f, k, 20000);
      if (!text) {
        out[k] = null;
        continue;
      }
      const lines = text.split('\n').map((s) => s.trim()).filter(Boolean);
      const parsed =
        fd.type === 'palette' ? parsePalette(text) : fd.type === 'pills' ? parsePills(text) :
        fd.type === 'notes' ? parseNotes(text) : fd.type === 'timeline' ? parseTimeline(text) : parseList(text);
      if (parsed.length !== lines.length) return `${fd.label}: какая-то строка не по формату`;
      out[k] = lines.join('\n');
    }
  }
  // защита от чужих колонок
  const allowed = new Set(fieldsOf(t).flatMap(columnsOf));
  for (const k of Object.keys(out)) if (!allowed.has(k)) delete out[k];
  return { values: out, old: oldFiles };
}

export async function saveFields(t: T, id: string, { values, old }: { values: Record<string, string | null>; old: string[] }) {
  const keys = Object.keys(values);
  if (keys.length)
    await env.DB.prepare(`UPDATE ${tableOf(t)} SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`)
      .bind(...keys.map((k) => values[k]), id).run();
  for (const name of old) await dropImage(name);
}

export const fileSrc = (name: string | null | undefined) => (name ? `/media/${name}?w=400` : null);
