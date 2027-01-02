ALTER TABLE history_items
ADD COLUMN transmission TEXT NOT NULL DEFAULT '';

ALTER TABLE history_items
ADD COLUMN engine_capacity TEXT NOT NULL DEFAULT '';
