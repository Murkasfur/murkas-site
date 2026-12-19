-- Отложенная публикация: когда выложить черновик (UTC). Пусто = не запланирован
ALTER TABLE posts ADD COLUMN scheduled_at TEXT;

-- Свои счётчики сайта по дням: переходы в соцсети (kind = 'out', target = платформа)
-- и визиты, где открыли 2+ страницы (kind = 'deep'). Без IP и cookies, только суммы.
CREATE TABLE site_hits (
  day TEXT NOT NULL,
  kind TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, kind, target)
);
