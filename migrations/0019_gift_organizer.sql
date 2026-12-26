-- Складчина: один из скинувшихся берётся купить подарок и оставляет свой Telegram (без @).
-- Виден только тем, кто сам скинулся на эту вещь.
ALTER TABLE gift_claims ADD COLUMN contact TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS gift_claims_organizer ON gift_claims (gift_id) WHERE contact IS NOT NULL;
