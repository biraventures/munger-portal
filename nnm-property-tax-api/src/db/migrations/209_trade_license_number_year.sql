-- Licence numbers carry the calendar year of issue after the serial: TLA00336/2026. Numbers already given get the year
-- they were issued in.
UPDATE trade_license_applications
   SET license_number = license_number || '/' || EXTRACT(YEAR FROM license_issued_on)::int
 WHERE license_number IS NOT NULL AND license_number NOT LIKE '%/%' AND license_issued_on IS NOT NULL;
