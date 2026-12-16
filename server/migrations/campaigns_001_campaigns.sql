-- BS-011: a gig is entered once and saved as a campaign (stage pre-gig now, post-gig later).
-- band_id scopes every row; the server takes it from the signed-in account, never the request.
CREATE TABLE campaigns (
  id                 text PRIMARY KEY,
  band_id            text NOT NULL REFERENCES bands (id) ON DELETE CASCADE,
  stage              text NOT NULL DEFAULT 'pre-gig' CHECK (stage IN ('pre-gig', 'post-gig')),
  venue              text NOT NULL,
  city               text NOT NULL,
  gig_date           date NOT NULL,
  gig_time           time NOT NULL,
  ticket_url         text NOT NULL DEFAULT '',
  ticket_price       text NOT NULL DEFAULT '',
  support_acts       jsonb NOT NULL DEFAULT '[]'::jsonb,
  message            text NOT NULL,
  -- Set by the pack job (BS-013) when generation starts; the gig is locked from then on.
  pack_started_at    timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX campaigns_band_idx ON campaigns (band_id, gig_date);
