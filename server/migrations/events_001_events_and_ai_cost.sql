-- BS-018: events (no media, only counts and ids), AI cost entries, and the caps that stop spend.
-- Money is stored in micro-euros (1 EUR = 1,000,000) so small per-call costs add up exactly.
CREATE TABLE events (
  id           bigserial PRIMARY KEY,
  band_id      text NOT NULL REFERENCES bands (id) ON DELETE CASCADE,
  campaign_id  text,
  kind         text NOT NULL CHECK (kind IN
    ('campaign_started', 'asset_generated', 'asset_approved', 'asset_vetoed',
     'asset_regenerated', 'campaign_exported')),
  props        jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX events_kind_time ON events (kind, created_at);
CREATE INDEX events_band_idx ON events (band_id);

-- One row per AI call, written before the call (state started, at the estimate) and settled after
-- (done, with the real cost, or failed). job_key is `<job id>:<step>` (D-063): a retried step finds
-- its entry instead of being charged twice.
CREATE TABLE ai_cost_entries (
  id            bigserial PRIMARY KEY,
  job_key       text NOT NULL UNIQUE,
  band_id       text NOT NULL REFERENCES bands (id) ON DELETE CASCADE,
  campaign_id   text,
  provider      text NOT NULL,
  kind          text NOT NULL CHECK (kind IN ('text', 'image')),
  state         text NOT NULL DEFAULT 'started' CHECK (state IN ('started', 'done', 'failed')),
  -- What earlier failed attempts of this step were billed; cost_micros is always the running total.
  prior_micros  bigint NOT NULL DEFAULT 0 CHECK (prior_micros >= 0),
  cost_micros   bigint NOT NULL CHECK (cost_micros >= 0),
  created_at    timestamptz NOT NULL DEFAULT now(),
  settled_at    timestamptz
);
CREATE INDEX ai_cost_band_time ON ai_cost_entries (band_id, created_at);
CREATE INDEX ai_cost_campaign ON ai_cost_entries (campaign_id);

-- Monthly caps (calendar month, UTC). Scope is 'global', 'band_default' (every band without its
-- own row) or a band id. Starting values are small on purpose; change them with `set-ai-cap`.
CREATE TABLE ai_caps (
  scope         text PRIMARY KEY,
  limit_micros  bigint NOT NULL CHECK (limit_micros >= 0)
);
INSERT INTO ai_caps (scope, limit_micros) VALUES ('global', 30000000), ('band_default', 5000000);
