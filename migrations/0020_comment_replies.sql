-- Комментарии: ответы (parent_id - комментарий верхнего уровня), лайки и просмотры
ALTER TABLE guestbook ADD COLUMN parent_id TEXT;
ALTER TABLE guestbook ADD COLUMN likes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE guestbook ADD COLUMN views INTEGER NOT NULL DEFAULT 0;
CREATE INDEX guestbook_parent ON guestbook (parent_id, created_at);

-- один лайк на комментарий с одного IP
CREATE TABLE guestbook_likes (
  entry_id TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  PRIMARY KEY (entry_id, ip_hash)
);
