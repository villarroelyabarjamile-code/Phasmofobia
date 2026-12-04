CREATE TABLE IF NOT EXISTS ghosts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  evidences JSONB NOT NULL DEFAULT '[]'::jsonb,
  sanity TEXT NOT NULL DEFAULT '',
  speed TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ
);

INSERT INTO ghosts (id, name) VALUES
  ('ghost-banshee', 'Banshee'),
  ('ghost-demon', 'Demon'),
  ('ghost-deogen', 'Deogen'),
  ('ghost-goryo', 'Goryo'),
  ('ghost-hantu', 'Hantu'),
  ('ghost-jinn', 'Jinn'),
  ('ghost-mare', 'Mare'),
  ('ghost-moroi', 'Moroi'),
  ('ghost-myling', 'Myling'),
  ('ghost-obake', 'Obake'),
  ('ghost-oni', 'Oni'),
  ('ghost-onryo', 'Onryo'),
  ('ghost-phantom', 'Phantom'),
  ('ghost-poltergeist', 'Poltergeist'),
  ('ghost-raiju', 'Raiju'),
  ('ghost-revenant', 'Revenant'),
  ('ghost-shade', 'Shade'),
  ('ghost-spirit', 'Spirit'),
  ('ghost-thaye', 'Thaye'),
  ('ghost-the-mimic', 'The Mimic'),
  ('ghost-the-twins', 'The Twins'),
  ('ghost-wraith', 'Wraith'),
  ('ghost-yokai', 'Yokai'),
  ('ghost-yurei', 'Yurei')
ON CONFLICT (id) DO NOTHING;
