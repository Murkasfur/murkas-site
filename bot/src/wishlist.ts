// Вишлист подарков из Telegram: прислал ссылку, пару слов или фото с подписью - вещь в черновиках.
// Показать на странице, поправить и перевести на английский - в админке /admin/gifts.
import type { Env } from './env';
import { downloadFile, send, edit, answer, esc, type Message, type CallbackQuery, type Keyboard } from './tg';
import { addGifts, giftLines, MAX_LINES, type NewGift } from '../../src/lib/admin/gift-add';
import { money } from '../../src/lib/gifts-core';
import { sniff, shortId } from '../../src/lib/media-core';

export const WANT_HELP = '<b>Вишлист</b>\nПришли ссылку на вещь, пару слов или фото с подписью. Несколько вещей - по одной на строку. Всё попадёт в черновики.';

const reply = (env: Env, chat: number, items: NewGift[]) => {
  const rows = items.map((g) => `• ${esc(g.title)}${g.price ? ` ≈ ${money(g.price)}` : ''}${g.image ? '' : ' <i>(без фото)</i>'}`);
  const kb: Keyboard = items.map((g) => [{ text: `🗑 Убрать: ${g.title.slice(0, 30)}`, callback_data: `wx:${g.id}` }]);
  kb.push([{ text: '🎁 Открыть вишлист', url: `${env.SITE_URL}/admin/gifts` }]);
  return send(env, chat, `В черновиках вишлиста ✅\n${rows.join('\n')}`, kb);
};

export async function wantText(env: Env, chat: number, text: string) {
  const lines = giftLines(text);
  if (!lines.length) return send(env, chat, WANT_HELP);
  if (lines.length > MAX_LINES) return send(env, chat, `За раз не больше ${MAX_LINES} строк`);
  return reply(env, chat, await addGifts(env.DB, lines, 'draft'));
}

/** Фото с подписью: первая строка подписи - название, ссылка из неё - на магазин */
export async function wantPhoto(env: Env, msg: Message, caption: string) {
  const chat = msg.chat.id;
  const file = msg.document ?? msg.photo![msg.photo!.length - 1];
  if ((file.file_size ?? 0) > 20 * 1024 * 1024) return send(env, chat, 'Больше 20 МБ - пришли поменьше.');
  const bytes = await downloadFile(env, file.file_id);
  const type = bytes && sniff(bytes);
  if (!bytes || !type) return send(env, chat, 'Не получилось прочитать картинку. Нужен JPG, PNG, WebP или GIF.');
  const name = `${shortId(10)}.${type.ext}`;
  await env.MEDIA.put(`media/${name}`, bytes, { httpMetadata: { contentType: type.mime } });
  const link = /https?:\/\/\S+/.exec(caption)?.[0] ?? '';
  const title = caption.replace(link, '').split('\n').map((l) => l.trim()).find(Boolean) ?? '';
  return reply(env, chat, await addGifts(env.DB, [`${title} ${link}`.trim()], 'draft', name));
}

export async function wantDelete(env: Env, cb: CallbackQuery, id: string) {
  const g = await env.DB.prepare(`SELECT title, image, status FROM gifts WHERE id = ?`).bind(id).first<{ title: string; image: string | null; status: string }>();
  // убрать отсюда можно только черновик: остальное уже могли выбрать друзья
  if (g && g.status !== 'draft') return answer(env, cb, 'Уже на странице, удалить можно в админке');
  if (g) {
    await env.DB.prepare(`DELETE FROM gifts WHERE id = ?`).bind(id).run();
    if (g.image) await env.MEDIA.delete(`media/${g.image}`);
  }
  await answer(env, cb, 'Убрало');
  const left = (cb.message!.reply_markup?.inline_keyboard ?? []).filter((r) => r[0].callback_data !== `wx:${id}`);
  return edit(env, cb.message!, `${esc(cb.message!.text ?? 'Вишлист')}\n\n<i>Убрало: ${esc(g?.title ?? 'вещь')}</i>`, left);
}
