-- Подтягивание новых постов из Telegram-канала через вебхук бота Студии.
-- Обновления сначала ложатся в очередь и разбираются пачкой через несколько секунд:
-- так альбом (несколько сообщений) собирается в один пост, а посты из Студии не дублируются.
CREATE TABLE IF NOT EXISTS tg_inbox (
  update_id INTEGER PRIMARY KEY,
  body      TEXT NOT NULL,
  at        INTEGER NOT NULL           -- когда пришло, мс
);
CREATE TABLE IF NOT EXISTS locks (
  name  TEXT PRIMARY KEY,
  until INTEGER NOT NULL
);
ALTER TABLE posts ADD COLUMN tg_group TEXT;   -- media_group_id альбома
