ALTER TABLE vehicles DROP COLUMN prices_json;

UPDATE vehicles
SET description = 'Imported Isuzu FRR90 side curtain with steel pagar. Contact us about the 25 ft option.'
WHERE id = 'isuzu-frr90'
  AND description = 'Imported Isuzu FRR90 side curtain with steel pagar. Contact us for the 25 ft option price.';
