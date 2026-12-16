-- BS-015: a review link lets bandmates see one campaign without an account. Only the SHA-256 of
-- the random token is stored (the token itself is shown to the driver once), so a database leak
-- gives no working link. Scoped to one campaign; removed with it.
CREATE TABLE review_links (
  id            text PRIMARY KEY,
  campaign_id   text NOT NULL REFERENCES campaigns (id) ON DELETE CASCADE,
  token_hash    text NOT NULL UNIQUE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL,
  revoked_at    timestamptz
);
CREATE INDEX review_links_campaign_idx ON review_links (campaign_id);

-- What bandmates answered. Written by BS-016 (one answer per reviewer per asset, newest wins);
-- read here so the driver can see who approved or vetoed and when. Never blocks anything (D-057).
CREATE TABLE review_decisions (
  id            text PRIMARY KEY,
  campaign_id   text NOT NULL REFERENCES campaigns (id) ON DELETE CASCADE,
  link_id       text REFERENCES review_links (id) ON DELETE SET NULL,
  reviewer      text NOT NULL,
  reviewer_key  text NOT NULL,
  asset_id      text NOT NULL,
  decision      text NOT NULL CHECK (decision IN ('approve', 'veto')),
  reason        text NOT NULL DEFAULT '',
  decided_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, reviewer_key, asset_id)
);
