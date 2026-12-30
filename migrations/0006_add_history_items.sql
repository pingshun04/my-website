CREATE TABLE history_items (
  id TEXT PRIMARY KEY,
  customer TEXT NOT NULL,
  vehicle TEXT NOT NULL,
  truck_condition TEXT NOT NULL DEFAULT '',
  truck_capacity TEXT NOT NULL DEFAULT '',
  body_length TEXT NOT NULL DEFAULT '',
  body_type TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

INSERT INTO history_items (
  id, customer, vehicle, truck_condition, truck_capacity, body_length, body_type
) VALUES (
  'history-trip-guard',
  'Trip Guard Sdn Bhd',
  'Isuzu FRR90',
  'Used',
  '1 Ton',
  '21.5 Feet',
  'Steel Cargo & Steel Pagar'
);
