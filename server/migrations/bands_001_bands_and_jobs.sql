-- BS-009: one band per account, and the jobs table (D-063).
-- Every table that holds a band's data carries band_id; the server resolves the band from the
-- signed-in account and never from the request, so one band cannot reach another's rows.
CREATE TABLE bands (
  id          text PRIMARY KEY,
  owner_id    text NOT NULL UNIQUE REFERENCES users (id) ON DELETE CASCADE,
  name        text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- Jobs are queued in Postgres and worked by the web server (spike BS-004). Claimed with
-- FOR UPDATE SKIP LOCKED; a claim also takes jobs whose lease has run out.
CREATE TABLE jobs (
  id            bigserial PRIMARY KEY,
  band_id       text NOT NULL REFERENCES bands (id) ON DELETE CASCADE,
  kind          text NOT NULL,
  payload       jsonb NOT NULL DEFAULT '{}'::jsonb,
  state         text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued', 'running', 'done', 'failed')),
  attempts      int NOT NULL DEFAULT 0,
  rate_limited  int NOT NULL DEFAULT 0,
  max_attempts  int NOT NULL DEFAULT 5,
  run_at        timestamptz NOT NULL DEFAULT now(),
  locked_by     text,
  lease_until   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  started_at    timestamptz,
  finished_at   timestamptz,
  last_error    text
);
CREATE INDEX jobs_claim ON jobs (run_at) WHERE state IN ('queued', 'running');
CREATE INDEX jobs_band_idx ON jobs (band_id);
