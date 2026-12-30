CREATE TABLE admins (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE admin_sessions (
  token_hash TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE login_attempts (
  username TEXT NOT NULL,
  ip TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  window_started INTEGER NOT NULL,
  PRIMARY KEY (username, ip)
);

CREATE TABLE vehicles (
  id TEXT PRIMARY KEY,
  brand TEXT NOT NULL,
  title TEXT NOT NULL,
  vehicle_type TEXT NOT NULL DEFAULT '',
  badge_label TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  specs TEXT NOT NULL DEFAULT '',
  features_json TEXT NOT NULL DEFAULT '[]',
  prices_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'available', 'sold', 'archived')),
  featured INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE vehicle_photos (
  id TEXT PRIMARY KEY,
  vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  object_key TEXT,
  legacy_url TEXT,
  alt_text TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  CHECK ((object_key IS NOT NULL AND legacy_url IS NULL) OR
         (object_key IS NULL AND legacy_url IS NOT NULL))
);

CREATE INDEX vehicles_public_order ON vehicles(status, featured, sort_order);
CREATE INDEX vehicle_photos_order ON vehicle_photos(vehicle_id, sort_order);

INSERT INTO vehicles (id, brand, title, vehicle_type, badge_label, description, specs, features_json, prices_json, status, featured, sort_order)
VALUES
('hino-700', 'Hino', 'Hino 700 E13C Prime Mover with 2-Axle Curtain-Side Trailer', 'HINO 700 SERIES · PRIME MOVER', 'Unregistered', 'Unregistered Hino 700 prime mover with 2-axle curtain-side trailer. Trade-in welcome.', 'Model SH1E · Rear leaf spring · 12,913 cc', '["Manual","12.9L · 6-cylinder","Euro 4","Trade-in welcome"]', '["Prime mover — RM 90,000; new tyres available for +RM 6,000","Trailer, sold as-is — RM 70,000; 41 ft × 8.5 ft × 9.5 ft · 2 axles","Trailer, refurbished — RM 90,000; new paint, curtain, 8 tyres and brake pump"]', 'available', 1, 0),
('isuzu-npr75', 'Isuzu', '18 ft Isuzu NPR75 Pro Double Cab Wooden Cargo', 'ISUZU NPR75 PRO · DOUBLE CAB', 'Unregistered', 'White Isuzu NPR75 Pro double cab with wooden cargo body. Trade-in accepted.', 'Road tax · 6 months · Insurance · 1 year', '["Diesel","4HK1 · 5.2L Turbo","6 nuts","5,000 kg / 7,500 kg application","Grade A · Like new","Tip-top condition","Ready stock · Trade-in accepted"]', '["On-the-road price — RM 125,800; trade-in accepted"]', 'available', 1, 1),
('isuzu-frr90', 'Isuzu', '21.5 ft Isuzu FRR90 Side Curtain with Steel Pagar', 'ISUZU FRR90 · SIDE CURTAIN', 'Ready stock', 'Imported Isuzu FRR90 side curtain with steel pagar. Contact us for the 25 ft option price.', 'Small cabin · No sleeping bed', '["Diesel · 4HK1 · 5.2L Turbo","BDM 7,500 kg / 13,500 kg","21.5 ft / 25 ft body options","Imported · Rear leaf spring","6 nuts · Big axles","Low mileage · Grade A","Ready stock · Trade-in accepted"]', '["Side curtain · 21.5 ft OTR — RM 148,800; contact us for 25 ft option pricing"]', 'available', 1, 2);

INSERT INTO vehicle_photos (id, vehicle_id, legacy_url, alt_text, sort_order) VALUES
('hino-700-photo-1', 'hino-700', '/assets/hino-700-01.jpeg', 'Red Hino 700 E13C prime mover with a red curtain-side trailer', 0),
('hino-700-photo-2', 'hino-700', '/assets/hino-700-02.jpeg', 'Front view of the red Hino 700', 1),
('hino-700-photo-3', 'hino-700', '/assets/hino-700-03.jpeg', 'Side view of the Hino prime mover and curtain-side trailer', 2),
('hino-700-photo-4', 'hino-700', '/assets/hino-700-04.jpeg', 'Rear view of the curtain-side trailer', 3),
('hino-700-photo-5', 'hino-700', '/assets/hino-700-05.jpeg', 'Rear three-quarter view of the trailer', 4),
('hino-700-photo-6', 'hino-700', '/assets/hino-700-06.jpeg', 'Close view of the trailer curtain and wheels', 5),
('hino-700-photo-7', 'hino-700', '/assets/hino-700-07.jpeg', 'Close view of the trailer body', 6),
('hino-700-photo-8', 'hino-700', '/assets/hino-700-08.jpeg', 'Close view of the trailer tyres', 7),
('isuzu-npr75-photo-1', 'isuzu-npr75', '/assets/isuzu-npr75-01.jpeg', 'White Isuzu NPR75 Pro double cab with wooden cargo body', 0),
('isuzu-npr75-photo-2', 'isuzu-npr75', '/assets/isuzu-npr75-02.jpeg', 'Front view of the Isuzu NPR75 Pro', 1),
('isuzu-npr75-photo-3', 'isuzu-npr75', '/assets/isuzu-npr75-03.jpeg', 'Front-side view of the Isuzu NPR75 Pro and wooden cargo body', 2),
('isuzu-npr75-photo-4', 'isuzu-npr75', '/assets/isuzu-npr75-04.jpeg', 'Rear-side view showing the Isuzu wooden cargo body', 3),
('isuzu-npr75-photo-5', 'isuzu-npr75', '/assets/isuzu-npr75-05.jpeg', 'Rear view of the Isuzu NPR75 Pro cargo body', 4),
('isuzu-npr75-photo-6', 'isuzu-npr75', '/assets/isuzu-npr75-06.jpeg', 'Opposite rear-side view of the Isuzu NPR75 Pro', 5),
('isuzu-npr75-photo-7', 'isuzu-npr75', '/assets/isuzu-npr75-07.jpeg', 'Side profile of the Isuzu NPR75 Pro double cab', 6),
('isuzu-npr75-photo-8', 'isuzu-npr75', '/assets/isuzu-npr75-08.jpeg', 'View from inside the wooden cargo body', 7),
('isuzu-npr75-photo-9', 'isuzu-npr75', '/assets/isuzu-npr75-09.jpeg', 'Rear passenger seats in the Isuzu double cab', 8),
('isuzu-npr75-photo-10', 'isuzu-npr75', '/assets/isuzu-npr75-10.jpeg', 'Driver cabin and controls in the Isuzu NPR75 Pro', 9),
('isuzu-frr90-photo-1', 'isuzu-frr90', '/assets/isuzu-frr90-01.jpeg', 'White Isuzu FRR90 with green side curtain and steel cargo body', 0),
('isuzu-frr90-photo-2', 'isuzu-frr90', '/assets/isuzu-frr90-02.jpeg', 'Front view of the Isuzu FRR90', 1),
('isuzu-frr90-photo-3', 'isuzu-frr90', '/assets/isuzu-frr90-03.jpeg', 'Opposite front three-quarter view of the Isuzu FRR90', 2),
('isuzu-frr90-photo-4', 'isuzu-frr90', '/assets/isuzu-frr90-04.jpeg', 'Side profile of the green-curtain Isuzu FRR90', 3),
('isuzu-frr90-photo-5', 'isuzu-frr90', '/assets/isuzu-frr90-05.jpeg', 'Rear three-quarter view of the Isuzu FRR90', 4),
('isuzu-frr90-photo-6', 'isuzu-frr90', '/assets/isuzu-frr90-06.jpeg', 'Rear view of the Isuzu FRR90 cargo body', 5),
('isuzu-frr90-photo-7', 'isuzu-frr90', '/assets/isuzu-frr90-07.jpeg', 'Opposite rear three-quarter view of the Isuzu FRR90', 6),
('isuzu-frr90-photo-8', 'isuzu-frr90', '/assets/isuzu-frr90-08.jpeg', 'Inside view of the Isuzu FRR90 cargo body and steel rails', 7),
('isuzu-frr90-photo-9', 'isuzu-frr90', '/assets/isuzu-frr90-09.jpeg', 'Close view of a rear wheel and tyre', 8),
('isuzu-frr90-photo-10', 'isuzu-frr90', '/assets/isuzu-frr90-10.jpeg', 'Interior view of the Isuzu FRR90 cabin', 9);
