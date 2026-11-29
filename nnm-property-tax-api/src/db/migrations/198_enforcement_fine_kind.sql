-- Mobile court: a fine can be imposed on the spot (instant, no notice) or after the notice period when the violator
-- is still found at fault. Kept on each fine for the collections register.
ALTER TABLE enforcement_fines
  ADD COLUMN IF NOT EXISTS fine_kind VARCHAR(16) NOT NULL DEFAULT 'after_notice' CHECK (fine_kind IN ('instant', 'after_notice'));
CREATE INDEX IF NOT EXISTS idx_enforcement_fines_imposed_at ON enforcement_fines (imposed_at);
