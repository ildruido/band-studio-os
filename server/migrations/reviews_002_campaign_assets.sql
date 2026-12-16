-- BS-016: the things a bandmate approves or vetoes. This is the smallest shape review needs (an id,
-- a kind and a label per campaign); the generation items (BS-012, BS-035) add their own columns
-- (files, AI flag fields, versions) to it rather than making a second table.
CREATE TABLE campaign_assets (
  id           text PRIMARY KEY,
  campaign_id  text NOT NULL REFERENCES campaigns (id) ON DELETE CASCADE,
  kind         text NOT NULL,
  label        text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX campaign_assets_campaign_idx ON campaign_assets (campaign_id);
-- Decisions point at a real asset of the same campaign; they go when the asset goes.
ALTER TABLE review_decisions
  ADD CONSTRAINT review_decisions_asset_fk FOREIGN KEY (asset_id) REFERENCES campaign_assets (id) ON DELETE CASCADE;
