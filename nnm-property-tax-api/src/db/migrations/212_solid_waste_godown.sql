-- Godown / warehouse has its own user charge rate: ₹100 a month (Munger Municipal Corporation, Dec 2026).
-- Where migration 210 already ran with godowns moved to "Other commercial establishment, Mall, Hotel, Bank", those
-- holdings are found from their last recorded type (property history, or the last demand notice) and moved to
-- "Godown, warehouse", with the annual charge on record reset (Bulk Waste Generators pay none).

WITH last_type AS (
  SELECT DISTINCT ON (holding_no) holding_no, trim(snapshot->'property'->>'solid_waste_charge_type') AS t
    FROM property_history
   WHERE snapshot->'property' ? 'solid_waste_charge_type'
   ORDER BY holding_no, version DESC, id DESC
), last_notice AS (
  SELECT DISTINCT ON (holding_no) holding_no, trim(snapshot->'property'->>'solid_waste_charge_type') AS t
    FROM demand_notices
   WHERE snapshot->'property' ? 'solid_waste_charge_type'
   ORDER BY holding_no, notice_date DESC, demand_no DESC
)
UPDATE properties p
   SET solid_waste_charge_type = 'Godown, warehouse',
       solid_waste_charge = CASE WHEN p.is_bwg THEN 0 ELSE 1200 END
 WHERE trim(p.solid_waste_charge_type) = 'Other commercial establishment, Mall, Hotel, Bank'
   AND (EXISTS (SELECT 1 FROM last_type h WHERE h.holding_no = p.holding_no AND h.t = 'Godown , Cold storage')
        OR EXISTS (SELECT 1 FROM last_notice n WHERE n.holding_no = p.holding_no AND n.t = 'Godown , Cold storage'));
