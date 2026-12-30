CREATE TABLE history_photos_new (
  id TEXT PRIMARY KEY,
  history_id TEXT NOT NULL REFERENCES history_items(id) ON DELETE CASCADE,
  photo_url TEXT NOT NULL,
  cloudinary_public_id TEXT,
  alt_text TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);

INSERT INTO history_photos_new (
  id, history_id, photo_url, cloudinary_public_id, alt_text, sort_order
)
SELECT id, history_id, legacy_url, cloudinary_public_id, alt_text, sort_order
FROM history_photos;

DROP TABLE history_photos;
ALTER TABLE history_photos_new RENAME TO history_photos;

CREATE INDEX history_photos_order ON history_photos(history_id, sort_order);
