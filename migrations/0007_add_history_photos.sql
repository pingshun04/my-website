CREATE TABLE history_photos (
  id TEXT PRIMARY KEY,
  history_id TEXT NOT NULL REFERENCES history_items(id) ON DELETE CASCADE,
  legacy_url TEXT,
  cloudinary_public_id TEXT,
  alt_text TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  CHECK ((legacy_url IS NOT NULL AND cloudinary_public_id IS NULL) OR
         (legacy_url IS NULL AND cloudinary_public_id IS NOT NULL))
);

CREATE INDEX history_photos_order ON history_photos(history_id, sort_order);

INSERT INTO history_photos (id, history_id, legacy_url, alt_text, sort_order)
VALUES (
  'history-trip-guard-photo-1',
  'history-trip-guard',
  '/assets/history-milestone.jpeg',
  'YL Kulai Motor delivery milestone with a truck, team members and company flag',
  0
);
