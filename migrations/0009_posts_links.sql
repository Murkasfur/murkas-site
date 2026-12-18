-- Студия: посты для сайта и соцсетей, короткие ссылки с подсчётом переходов.

-- Пост. Текст пишется на одном языке (lang), второй язык - перевод (DeepSeek или руками).
CREATE TABLE posts (
  id           TEXT PRIMARY KEY,
  status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'hidden')),
  source       TEXT NOT NULL DEFAULT 'studio' CHECK (source IN ('studio', 'telegram', 'tiktok')),
  source_url   TEXT,                -- для импортированных: ссылка на оригинал
  lang         TEXT NOT NULL DEFAULT 'ru' CHECK (lang IN ('ru', 'en')),
  text_ru      TEXT,
  text_en      TEXT,
  translation  TEXT NOT NULL DEFAULT 'auto' CHECK (translation IN ('auto', 'checked', 'off')),
  tr_stale     INTEGER NOT NULL DEFAULT 0, -- оригинал поменялся после перевода
  tags         TEXT,                -- через запятую, без #
  sensitive    INTEGER NOT NULL DEFAULT 0, -- 18+ намёки: на сайте размыто
  pinned       INTEGER NOT NULL DEFAULT 0,
  views        INTEGER NOT NULL DEFAULT 0, -- просмотры на сайте
  tg_views     INTEGER,             -- просмотры в Telegram (если канал публичный)
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now')),
  published_at TEXT
);
CREATE INDEX posts_feed ON posts (status, pinned DESC, published_at DESC);

-- Фото и видео поста. Файл лежит в R2 media/<id>.<ext> и отдаётся через /media
CREATE TABLE post_media (
  id       TEXT PRIMARY KEY,
  post_id  TEXT NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  kind     TEXT NOT NULL CHECK (kind IN ('image', 'video')),
  r2_key   TEXT NOT NULL,
  mime     TEXT,
  bytes    INTEGER
);
CREATE INDEX post_media_post ON post_media (post_id, position);

-- Куда пост уходит: одна строка на платформу
CREATE TABLE post_targets (
  post_id     TEXT NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  platform    TEXT NOT NULL,
  enabled     INTEGER NOT NULL DEFAULT 1,
  lang        TEXT NOT NULL DEFAULT 'ru' CHECK (lang IN ('ru', 'en')),
  text        TEXT,                 -- свой текст для этой платформы (например, сокращённый), иначе общий
  status      TEXT NOT NULL DEFAULT 'idle' CHECK (status IN ('idle', 'done', 'error')),
  url         TEXT,
  external_id TEXT,
  error       TEXT,
  updated_at  TEXT,
  PRIMARY KEY (post_id, platform)
);

-- Просмотры постов на сайте по дням (для графиков)
CREATE TABLE post_views (
  post_id TEXT NOT NULL,
  day     TEXT NOT NULL,
  n       INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (post_id, day)
);

-- Короткие ссылки murkas.net/go/<id>
CREATE TABLE links (
  id         TEXT PRIMARY KEY,
  target     TEXT NOT NULL,
  title      TEXT,
  post_id    TEXT,
  platform   TEXT,
  archived   INTEGER NOT NULL DEFAULT 0,
  clicks     INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Переходы. IP не храним: только страна, тип устройства и откуда пришли
CREATE TABLE link_clicks (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  link_id TEXT NOT NULL,
  at      TEXT NOT NULL DEFAULT (datetime('now')),
  country TEXT,
  device  TEXT,
  referer TEXT
);
CREATE INDEX link_clicks_link ON link_clicks (link_id, at);
CREATE INDEX link_clicks_at ON link_clicks (at);
