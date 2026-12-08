-- A receipt's recorded years now move "tax paid till" when approved (paymentDateCorrection.service.ts advancePaidTill).
-- Year corrections approved before that are applied here: for each holding, the latest year paid on an approved year
-- correction, when its first year follows on from "tax paid till" (or "tax paid till" is blank) and is later than it;
-- unpaid demand notices of those holdings are closed.
WITH best AS (
  SELECT DISTINCT ON (c.holding_no) c.holding_no, c.year_from, c.year_to
    FROM payment_date_corrections c
   WHERE c.kind = 'year' AND c.status = 'approved'
   ORDER BY c.holding_no, c.year_to DESC
), moved AS (
  UPDATE properties p
     SET tax_paid_till_year = b.year_to || '-' || (b.year_to + 1)
    FROM best b
   WHERE p.holding_no = b.holding_no
     AND (p.tax_paid_till_year IS NULL OR btrim(p.tax_paid_till_year) = ''
          OR (left(p.tax_paid_till_year, 4) ~ '^[0-9]{4}$'
              AND left(p.tax_paid_till_year, 4)::int < b.year_to
              AND b.year_from <= left(p.tax_paid_till_year, 4)::int + 1))
  RETURNING p.holding_no
)
UPDATE demand_notices d SET superseded = TRUE
  FROM moved m
 WHERE d.holding_no = m.holding_no AND d.settled = FALSE AND d.cancelled = FALSE AND d.superseded = FALSE;
