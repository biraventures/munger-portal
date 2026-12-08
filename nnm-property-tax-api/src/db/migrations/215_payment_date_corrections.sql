-- Correcting a recorded tax payment (Dec 2026), asked for by the Tax Daroga and approved directly by the Municipal
-- Commissioner (every request is kept):
--   kind 'date' - the receipt took a wrong date (initial upload: a day-month mix-up, e.g. 12-08-2026 read as 8 December);
--   kind 'year' - the receipt does not say which assessment year(s) it paid for: the years are recorded on it.
CREATE TABLE IF NOT EXISTS payment_date_corrections (
  id                    BIGSERIAL PRIMARY KEY,
  receipt_no            VARCHAR(64)  NOT NULL REFERENCES transactions(receipt_no) ON UPDATE CASCADE,
  holding_no            VARCHAR(32)  NOT NULL,
  kind                  VARCHAR(8)   NOT NULL DEFAULT 'date' CHECK (kind IN ('date', 'year')),
  old_date              TIMESTAMPTZ  NOT NULL,
  new_date              DATE,
  old_years             TEXT,
  year_from             SMALLINT,
  year_to               SMALLINT,
  reason                TEXT         NOT NULL,
  status                VARCHAR(16)  NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  requested_by_username VARCHAR(64)  NOT NULL,
  requested_by_name     VARCHAR(255) NOT NULL,
  requested_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
  decided_by_name       VARCHAR(255),
  decided_at            TIMESTAMPTZ,
  decision_remarks      TEXT,
  CHECK ((kind = 'date' AND new_date IS NOT NULL) OR (kind = 'year' AND year_from IS NOT NULL AND year_to >= year_from))
);
-- One open request of each kind per receipt.
CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_date_correction_pending ON payment_date_corrections (receipt_no, kind) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_payment_date_corrections_status ON payment_date_corrections (status, requested_at);
