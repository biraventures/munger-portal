-- Licence numbers for trade licences issued through the portal: TLA_____ for an annual turnover up to Rs 10 lakh and
-- TLB_____ above it, continuing the offline registers (last offline entries TLA00335 and TLB00253). A number is given
-- at final approval; a renewal of a licence issued here keeps its number (same turnover category).

ALTER TABLE trade_license_applications ADD COLUMN IF NOT EXISTS license_number varchar(16);
CREATE UNIQUE INDEX IF NOT EXISTS trade_license_applications_license_number_uq
  ON trade_license_applications (license_number) WHERE license_number IS NOT NULL AND application_type = 'new';

CREATE TABLE IF NOT EXISTS trade_license_number_series (
  prefix   varchar(8) PRIMARY KEY,
  last_no  integer NOT NULL
);
INSERT INTO trade_license_number_series (prefix, last_no) VALUES ('TLA', 335), ('TLB', 253) ON CONFLICT (prefix) DO NOTHING;
