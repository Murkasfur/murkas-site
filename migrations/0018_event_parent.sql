-- Подивенты: парад, танцы или мит внутри конвента. Это такая же строка в events,
-- но с parent_id. Фото привязываются к ней как обычно, через media.event_id.
-- Вложенность одна: у подивента своих подивентов не бывает.
-- Пустая дата у подивента = те же дни, что у родителя.
ALTER TABLE events ADD COLUMN parent_id TEXT REFERENCES events (id) ON DELETE SET NULL;
CREATE INDEX events_parent ON events (parent_id);
