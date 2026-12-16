-- Named reviews_003 so it runs after reviews_002 (which makes campaign_assets): migrations run in name order.
-- BS-017: what an export needs to know about each asset. campaign_assets (BS-016) holds the id,
-- kind and label; the generation items (BS-013) fill in these columns when they make an asset.
-- The file sits in the row for now (like reference images); object storage comes with the
-- files module. An asset with no file yet is listed in the export description but not shipped.
ALTER TABLE campaign_assets
  ADD COLUMN format          text NOT NULL DEFAULT '',
  ADD COLUMN mime            text NOT NULL DEFAULT 'image/png'
    CHECK (mime IN ('image/png', 'image/jpeg', 'application/pdf')),
  ADD COLUMN file            bytea,
  ADD COLUMN caption         text NOT NULL DEFAULT '',
  ADD COLUMN ai_source_type  text NOT NULL DEFAULT 'none'
    CHECK (ai_source_type IN ('trainedAlgorithmicMedia', 'compositeWithTrainedAlgorithmicMedia', 'none')),
  ADD COLUMN ai_provider     text NOT NULL DEFAULT '',
  ADD COLUMN made_on         date;
-- Fail closed: whoever inserts an asset must say whether AI made it. A silent default of 'none'
-- would let AI art leave unmarked.
ALTER TABLE campaign_assets ALTER COLUMN ai_source_type DROP DEFAULT;
