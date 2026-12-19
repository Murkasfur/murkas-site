-- Авторы постов: друзья, которые пишут в канал, и пародийные аккаунты.
-- У поста author_id = NULL значит «Murkas». fwd_from - подпись «Переслано от …» из выгрузки Telegram.
CREATE TABLE IF NOT EXISTS authors (
  id         TEXT PRIMARY KEY,               -- адрес страницы: /posts/by/<id>
  name       TEXT NOT NULL,
  name_en    TEXT,
  bio_ru     TEXT,
  bio_en     TEXT,
  avatar     TEXT,                           -- ключ в R2 (media/<file>)
  links      TEXT,                           -- JSON [{label, url}]
  parody     INTEGER NOT NULL DEFAULT 0,
  page       INTEGER NOT NULL DEFAULT 1,     -- 0: только имя на постах, без страницы
  aliases    TEXT,                           -- JSON: как автор записан в выгрузках
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
ALTER TABLE posts ADD COLUMN author_id TEXT REFERENCES authors (id) ON DELETE SET NULL;
ALTER TABLE posts ADD COLUMN fwd_from TEXT;
CREATE INDEX IF NOT EXISTS posts_author ON posts (author_id, published_at);
