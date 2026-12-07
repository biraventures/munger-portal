-- New solid waste user charge rates approved by Munger Municipal Corporation (Dec 2026), applying to every unpaid year
-- (src/constants/taxRates.ts SOLID_WASTE_RATE). Every holding is moved from its earlier user type to the new one:
--   Shop                                  -> Shop (upto / above 1000 sq ft), by built-up area of the floors in use
--   Marriage hall, festival hall, ...     -> Small / Medium / Large marriage hall (upto 4000 / 8000 / above), by area
--   Restaurant / hotel, star hotel, commercial / government office / coaching / education, SMEs
--                                         -> Other commercial establishment, Mall, Hotel, Bank
--   Godown, cold storage                  -> Godown, warehouse
--   Pvt and government nursery            -> Private primary school
--   Clinic, dispensary, laboratory        -> Private clinic
--   Hospital (either size)                -> Private nursing home, Hospital
-- Residential House, BPL House/ Slum, Street Vendor, Religious places and Apartment/RWA keep their names.
-- The stored annual charge (properties.solid_waste_charge) is set from the new monthly rate.

CREATE TEMP TABLE sw_area ON COMMIT DROP AS
  SELECT holding_no, COALESCE(SUM(buildup_sqft), 0) AS sqft
    FROM floors
   WHERE COALESCE(closing_year, '') = ''
   GROUP BY holding_no;

UPDATE properties p
   SET solid_waste_charge_type = CASE
         WHEN COALESCE((SELECT a.sqft FROM sw_area a WHERE a.holding_no = p.holding_no), 0) > 1000 THEN 'Shop (above 1000 sq ft)'
         ELSE 'Shop (upto 1000 sq ft)'
       END
 WHERE trim(p.solid_waste_charge_type) = 'Shop';

UPDATE properties p
   SET solid_waste_charge_type = CASE
         WHEN COALESCE((SELECT a.sqft FROM sw_area a WHERE a.holding_no = p.holding_no), 0) > 8000 THEN 'Large marriage hall (above 8000 sq ft)'
         WHEN COALESCE((SELECT a.sqft FROM sw_area a WHERE a.holding_no = p.holding_no), 0) > 4000 THEN 'Medium marriage hall (upto 8000 sq ft)'
         ELSE 'Small marriage hall (upto 4000 sq ft)'
       END
 WHERE trim(p.solid_waste_charge_type) = 'Marriage hall, festival hall, exhibition, trade fair';

UPDATE properties
   SET solid_waste_charge_type = CASE trim(solid_waste_charge_type)
         WHEN 'Restaurant/Rest house/Dharamshala/ Hotel' THEN 'Other commercial establishment, Mall, Hotel, Bank'
         WHEN 'Star hotel/ equivalent hotel' THEN 'Other commercial establishment, Mall, Hotel, Bank'
         WHEN 'Commercial office, government office, insurance office, coaching, education instt' THEN 'Other commercial establishment, Mall, Hotel, Bank'
         WHEN 'SMEs generating 10 Kg waste per day' THEN 'Other commercial establishment, Mall, Hotel, Bank'
         WHEN 'Godown , Cold storage' THEN 'Godown, warehouse'
         WHEN 'Pvt and government nursery' THEN 'Private primary school'
         WHEN 'Clinic, Dispensary, Laboratory' THEN 'Private clinic'
         WHEN 'Hospital (upto 50 beds)' THEN 'Private nursing home, Hospital'
         WHEN 'Hospital( above 50 beds)' THEN 'Private nursing home, Hospital'
       END
 WHERE trim(solid_waste_charge_type) IN (
   'Restaurant/Rest house/Dharamshala/ Hotel', 'Star hotel/ equivalent hotel',
   'Commercial office, government office, insurance office, coaching, education instt',
   'SMEs generating 10 Kg waste per day', 'Godown , Cold storage', 'Pvt and government nursery',
   'Clinic, Dispensary, Laboratory', 'Hospital (upto 50 beds)', 'Hospital( above 50 beds)');

-- The annual charge on record, from the new monthly rates (Bulk Waste Generators pay none).
UPDATE properties
   SET solid_waste_charge = CASE WHEN is_bwg THEN 0 ELSE 12 * CASE trim(solid_waste_charge_type)
         WHEN 'Residential House' THEN 30
         WHEN 'Shop (upto 1000 sq ft)' THEN 40
         WHEN 'Shop (above 1000 sq ft)' THEN 50
         WHEN 'Godown, warehouse' THEN 100
         WHEN 'Other commercial establishment, Mall, Hotel, Bank' THEN 180
         WHEN 'State / Central non-commercial institution' THEN 500
         WHEN 'Private primary school' THEN 100
         WHEN 'Private middle school' THEN 130
         WHEN 'Private high school' THEN 160
         WHEN 'Private clinic' THEN 100
         WHEN 'Private nursing home, Hospital' THEN 180
         WHEN 'Small marriage hall (upto 4000 sq ft)' THEN 200
         WHEN 'Medium marriage hall (upto 8000 sq ft)' THEN 300
         WHEN 'Large marriage hall (above 8000 sq ft)' THEN 400
         WHEN 'BPL House/ Slum' THEN 0
         WHEN 'Street Vendor' THEN 50
         WHEN 'Religious places' THEN 100
         WHEN 'Apartment/RWA' THEN 1500
       END END
 WHERE solid_waste_charge_type IS NOT NULL
   AND trim(solid_waste_charge_type) IN (
     'Residential House', 'Shop (upto 1000 sq ft)', 'Shop (above 1000 sq ft)', 'Godown, warehouse', 'Other commercial establishment, Mall, Hotel, Bank',
     'State / Central non-commercial institution', 'Private primary school', 'Private middle school', 'Private high school',
     'Private clinic', 'Private nursing home, Hospital', 'Small marriage hall (upto 4000 sq ft)',
     'Medium marriage hall (upto 8000 sq ft)', 'Large marriage hall (above 8000 sq ft)', 'BPL House/ Slum', 'Street Vendor',
     'Religious places', 'Apartment/RWA');
