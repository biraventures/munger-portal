-- Old (MUNG-MIG-) holdings whose old record gave no creation year were created with the current year as their creation
-- year, so no past years were due. They now default to 1990-91: with no last payment year the dues run from 1990 (and
-- with one, from the year after it). Only holdings still on the defaulted year, with no payment taken, are changed;
-- survey entries still in progress for them are changed with them, so that approving one does not put the old year back.

CREATE TEMP TABLE mig_defaulted ON COMMIT DROP AS
SELECT p.holding_no, p.holding_creation_year AS old_year
  FROM properties p
 WHERE p.holding_no LIKE 'MUNG-MIG-%'
   AND p.holding_creation_year = p.assessment_year
   AND p.holding_creation_year <> '1990-1991'
   AND NOT EXISTS (SELECT 1 FROM transactions t WHERE t.holding_no = p.holding_no)
   AND NOT EXISTS (SELECT 1 FROM mig_records m WHERE m.holding_no = p.holding_no AND btrim(COALESCE(m.holding_creation_year, '')) <> '');

UPDATE properties p SET holding_creation_year = '1990-1991'
  FROM mig_defaulted d WHERE d.holding_no = p.holding_no;

UPDATE property_discrepancy_requests r
   SET proposed_data = jsonb_set(r.proposed_data::jsonb, '{holdingCreationYear}', '"1990-1991"')
  FROM mig_defaulted d
 WHERE d.holding_no = r.holding_no AND r.status IN ('pending', 'reverted')
   AND r.proposed_data->>'holdingCreationYear' = d.old_year;
