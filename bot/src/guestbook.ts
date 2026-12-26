// Комментарии на главной: уведомление о новом комментарии и кнопки «Скрыть» / «Вернуть» под ним.
import type { Env } from './env';
import { send, edit, answer, esc, type CallbackQuery, type Keyboard } from './tg';
import type { GbEntry } from '../../src/lib/guestbook-core';

const getEntry = (env: Env, id: string) => env.DB.prepare(`SELECT * FROM guestbook WHERE id = ?`).bind(id).first<GbEntry>();

const entryText = (e: GbEntry) =>
  `💬 <b>${e.status === 'hidden' ? 'Комментарий скрыт с сайта' : e.parent_id ? 'Новый ответ в комментариях' : 'Новый комментарий на сайте'}</b>\n\n<b>${esc(e.name)}</b>\n${esc(e.text)}`;

const entryKb = (env: Env, e: GbEntry): Keyboard => [
  [
    e.status === 'hidden' ? { text: '👁 Вернуть на сайт', callback_data: `gb:show:${e.id}` } : { text: '🙈 Скрыть', callback_data: `gb:hide:${e.id}` },
    { text: '↩️ Ответить', url: `${env.SITE_URL}/admin/guestbook?id=${e.id}` },
  ],
  ...(e.status === 'visible' ? [[{ text: 'Открыть на сайте', url: `${env.SITE_URL}${e.lang === 'ru' ? '/ru' : ''}/#g-${e.id}` }]] : []),
];

/** Вызывается сайтом (RPC) сразу после новой записи */
export async function notifyGuestbook(env: Env, id: string) {
  const e = await getEntry(env, id);
  if (!e) return;
  for (const chat of env.ADMIN_IDS.split(',').map((s) => +s.trim()).filter(Boolean)) await send(env, chat, entryText(e), entryKb(env, e));
}

export async function guestbookCallback(env: Env, cb: CallbackQuery) {
  const [, action, id = ''] = (cb.data ?? '').split(':');
  await env.DB.prepare(`UPDATE guestbook SET status = ? WHERE id = ?`).bind(action === 'hide' ? 'hidden' : 'visible', id).run();
  const e = await getEntry(env, id);
  if (!e) return answer(env, cb, 'Этот комментарий уже удалён');
  await answer(env, cb, e.status === 'hidden' ? 'Скрыто с сайта' : 'Снова на сайте');
  return edit(env, cb.message!, entryText(e), entryKb(env, e));
}
