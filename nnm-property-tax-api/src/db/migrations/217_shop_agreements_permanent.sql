-- Shop agreement documents (Dec 2026): uploaded by the Stall Prabhari with the agreement number and date, approved
-- directly by the Municipal Commissioner, and then kept for ever.
--   - An approved agreement is never replaced or changed: a later agreement for the shop is added alongside it (with its
--     own number and date) - a shop keeps every agreement it has had. The latest (by agreement date) is the current one.
--   - Approved agreements cannot be updated or deleted (trigger below).
--   - Requests go to the Commissioner only (one stage); requests already waiting with the Stall Prabhari, City Manager or
--     DMC move to the Commissioner.

ALTER TABLE shop_agreement_documents DROP CONSTRAINT IF EXISTS shop_agreement_documents_shop_no_key;
ALTER TABLE shop_agreement_documents
  ADD COLUMN IF NOT EXISTS agreement_number VARCHAR(100),
  ADD COLUMN IF NOT EXISTS agreement_date   DATE,
  ADD COLUMN IF NOT EXISTS approved_by      VARCHAR(255),
  ADD COLUMN IF NOT EXISTS approved_at      TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS request_id       BIGINT;
CREATE INDEX IF NOT EXISTS idx_shop_agreement_documents_shop ON shop_agreement_documents (shop_no, agreement_date DESC NULLS LAST, id DESC);
-- The same agreement number is not entered twice for a shop.
CREATE UNIQUE INDEX IF NOT EXISTS uq_shop_agreement_documents_number
  ON shop_agreement_documents (shop_no, upper(btrim(agreement_number))) WHERE agreement_number IS NOT NULL;

ALTER TABLE shop_agreement_document_requests
  ADD COLUMN IF NOT EXISTS agreement_number VARCHAR(100),
  ADD COLUMN IF NOT EXISTS agreement_date   DATE;
ALTER TABLE shop_agreement_document_requests DROP CONSTRAINT IF EXISTS shop_agreement_document_requests_current_stage_check;
ALTER TABLE shop_agreement_document_requests
  ADD CONSTRAINT shop_agreement_document_requests_current_stage_check
  CHECK (current_stage IN ('stall_prabhari', 'city_manager', 'deputy_commissioner', 'commissioner'));
UPDATE shop_agreement_document_requests SET current_stage = 'commissioner' WHERE status = 'pending';
ALTER TABLE shop_agreement_document_requests ALTER COLUMN current_stage SET DEFAULT 'commissioner';

-- Saved for ever: an approved agreement document cannot be changed or removed.
CREATE OR REPLACE FUNCTION shop_agreement_documents_permanent() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'An approved shop agreement document is permanent - it cannot be changed or deleted (add a new agreement instead).';
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_shop_agreement_documents_permanent ON shop_agreement_documents;
CREATE TRIGGER trg_shop_agreement_documents_permanent
  BEFORE UPDATE OR DELETE ON shop_agreement_documents
  FOR EACH ROW EXECUTE FUNCTION shop_agreement_documents_permanent();
