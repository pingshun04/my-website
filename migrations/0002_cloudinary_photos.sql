ALTER TABLE vehicle_photos ADD COLUMN cloudinary_public_id TEXT;

CREATE UNIQUE INDEX vehicle_photos_cloudinary_public_id
ON vehicle_photos(cloudinary_public_id)
WHERE cloudinary_public_id IS NOT NULL;
