-- BS-010: the band's identity (genre tags, grit, "never like this" list, reference images).
-- band_identities holds the current values; every change that alters them (or the band name or
-- the reference images) adds a numbered snapshot, so a later generation can record the version
-- it used and the inputs of that version can be read back.
CREATE TABLE band_identities (
  band_id     text PRIMARY KEY REFERENCES bands (id) ON DELETE CASCADE,
  genres      jsonb NOT NULL DEFAULT '[]'::jsonb,
  grit        smallint NOT NULL DEFAULT 3 CHECK (grit BETWEEN 1 AND 5),
  never       jsonb NOT NULL DEFAULT '[]'::jsonb,
  version     int NOT NULL DEFAULT 0,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE band_identity_versions (
  band_id     text NOT NULL REFERENCES bands (id) ON DELETE CASCADE,
  version     int NOT NULL,
  snapshot    jsonb NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (band_id, version)
);

-- Reference images, stored in Postgres for now: the phone shrinks each one before upload, so a
-- row is small. They move to object storage when the file module lands (D-059, BS-003).
CREATE TABLE band_reference_images (
  id            text PRIMARY KEY,
  band_id       text NOT NULL REFERENCES bands (id) ON DELETE CASCADE,
  content_type  text NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  size          int NOT NULL,
  credit        text NOT NULL DEFAULT '',
  data          bytea NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX band_reference_images_band_idx ON band_reference_images (band_id, created_at);
