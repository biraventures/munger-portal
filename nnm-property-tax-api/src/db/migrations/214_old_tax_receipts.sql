-- Tax paid earlier (offline / old system) but never entered here (Dec 2026). The Tax Daroga records the old bill:
-- bill / receipt number, date, the assessment years it paid for, the ARV of those years as on the bill, the holding tax
-- (and any user charge / late fee) and the total paid, with a photo / scan of the bill. Recording it settles those years:
-- the tax history gets the bill's ARV and tax for them (an override stage), "tax paid till" moves to the last year paid
-- (and the user charge paid-till, when the bill included it), open demand notices are closed, and the payment shows in
-- the holding's payment history.
CREATE TABLE IF NOT EXISTS old_tax_receipts (
  id                        BIGSERIAL PRIMARY KEY,
  holding_no                VARCHAR(32)   NOT NULL REFERENCES properties(holding_no) ON UPDATE CASCADE,
  bill_no                   VARCHAR(100)  NOT NULL,
  bill_date                 DATE          NOT NULL,
  year_from                 SMALLINT      NOT NULL,
  year_to                   SMALLINT      NOT NULL,
  arv                       NUMERIC(14,2) NOT NULL,
  holding_tax               NUMERIC(14,2) NOT NULL,
  user_charge               NUMERIC(14,2) NOT NULL DEFAULT 0,
  late_fee                  NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_paid                NUMERIC(14,2) NOT NULL,
  remarks                   TEXT,
  proof_path                TEXT          NOT NULL,
  previous_tax_paid_till    VARCHAR(16),
  previous_sw_paid_till     VARCHAR(16),
  override_stage_id         BIGINT,
  notices_closed            INTEGER       NOT NULL DEFAULT 0,
  entered_by_username       VARCHAR(64)   NOT NULL,
  entered_by_name           VARCHAR(255)  NOT NULL,
  entered_at                TIMESTAMPTZ   NOT NULL DEFAULT now(),
  CHECK (year_to >= year_from),
  CHECK (arv >= 0 AND holding_tax >= 0 AND user_charge >= 0 AND late_fee >= 0 AND total_paid > 0)
);
CREATE INDEX IF NOT EXISTS idx_old_tax_receipts_holding ON old_tax_receipts (holding_no, entered_at DESC);
-- The same bill is not entered twice for a holding.
CREATE UNIQUE INDEX IF NOT EXISTS uq_old_tax_receipts_bill ON old_tax_receipts (holding_no, upper(btrim(bill_no)));
