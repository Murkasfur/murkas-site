-- Вишлист подарков (/gifts). Цены в центах, CAD.
CREATE TABLE IF NOT EXISTS gifts (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  title_en   TEXT,
  note       TEXT,
  note_en    TEXT,
  link       TEXT,
  image      TEXT,                              -- имя файла в R2 media/
  price      INTEGER,                           -- центы, NULL = цена неизвестна
  category   TEXT NOT NULL DEFAULT 'other',
  want       INTEGER NOT NULL DEFAULT 0,        -- 1 = «Очень хочу»
  shared     INTEGER NOT NULL DEFAULT 0,        -- 1 = можно скинуться
  status     TEXT NOT NULL DEFAULT 'draft',     -- draft | live | done
  done_by    TEXT,                              -- кто подарил (для «Уже подарили»)
  position   INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Кто что дарит. kind: full - весь подарок, share - часть суммы.
-- token_hash - хэш личного ключа, по которому даритель может передумать.
CREATE TABLE IF NOT EXISTS gift_claims (
  id         TEXT PRIMARY KEY,
  gift_id    TEXT NOT NULL REFERENCES gifts (id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,
  name       TEXT,
  amount     INTEGER,
  token_hash TEXT NOT NULL UNIQUE,
  ip_hash    TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- один подарок целиком может взять только один человек
CREATE UNIQUE INDEX IF NOT EXISTS gift_claims_full ON gift_claims (gift_id) WHERE kind = 'full';
CREATE INDEX IF NOT EXISTS gift_claims_gift ON gift_claims (gift_id);
CREATE INDEX IF NOT EXISTS gift_claims_ip ON gift_claims (ip_hash, created_at);
