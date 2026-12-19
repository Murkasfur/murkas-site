-- Авторы по ID аккаунта Telegram (from_id), а не по подписи: подписи меняются, ID нет.
-- Пересылки - отдельно от авторов: источник репоста (канал или человек) в таблице sources.
ALTER TABLE authors ADD COLUMN tg_id TEXT;          -- user123..., склеенные ID лежат в aliases
ALTER TABLE authors ADD COLUMN auto INTEGER NOT NULL DEFAULT 1; -- заведён импортом и ещё не правился руками
CREATE UNIQUE INDEX IF NOT EXISTS authors_tg ON authors (tg_id);
ALTER TABLE posts ADD COLUMN fwd_id TEXT;            -- откуда переслано (user/channel ID)
ALTER TABLE posts ADD COLUMN author_manual INTEGER NOT NULL DEFAULT 0; -- автора поставили руками, импорт не трогает
CREATE TABLE IF NOT EXISTS sources (
  id   TEXT PRIMARY KEY,                             -- ID из выгрузки или name:<имя>
  name TEXT NOT NULL,
  bot  INTEGER NOT NULL DEFAULT 0
);
