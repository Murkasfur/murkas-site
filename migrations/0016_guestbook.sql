-- Гостевая книга (/guestbook): записи гостей появляются сразу, без одобрения.
-- hidden = Рома скрыл запись в боте или админке, её можно вернуть.
CREATE TABLE guestbook (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  text       TEXT NOT NULL,
  icon       TEXT NOT NULL DEFAULT 'pets',      -- значок вместо аватара, список в src/lib/guestbook-core.ts
  lang       TEXT NOT NULL DEFAULT 'en',        -- на какой версии сайта написано
  status     TEXT NOT NULL DEFAULT 'visible' CHECK (status IN ('visible', 'hidden')),
  reply      TEXT,                              -- ответ от Murkas под записью
  replied_at TEXT,
  ip_hash    TEXT,                              -- хэш, только для лимита записей
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX guestbook_feed ON guestbook (status, created_at);
CREATE INDEX guestbook_ip ON guestbook (ip_hash, created_at);
