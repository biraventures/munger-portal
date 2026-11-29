-- Encroachment / mobile court: a notice is generated as soon as a case is reported, issued in the name of the City
-- Manager and printed two to an A4 sheet (with receiving strips). The time given runs from when it is served.
-- A new attendance role, the Encroachment / Mobile Court Nodal, prints the notices for both modules.

DO $$
DECLARE def text;
BEGIN
  SELECT pg_get_constraintdef(oid) INTO def FROM pg_constraint WHERE conrelid = 'attendance_users'::regclass AND conname = 'attendance_users_role_check';
  IF def IS NOT NULL AND position('enforcement_nodal' IN def) = 0 THEN
    def := regexp_replace(def, '''mobile_court_staff''(::character varying)?(::text)?', '''mobile_court_staff''\1\2, ''enforcement_nodal''\1\2');
    EXECUTE 'ALTER TABLE attendance_users DROP CONSTRAINT attendance_users_role_check';
    EXECUTE 'ALTER TABLE attendance_users ADD CONSTRAINT attendance_users_role_check ' || def;
  END IF;
END $$;

-- Encroachment notices: generated ones carry the time given (24 hours / 15 days); printing is counted.
ALTER TABLE encroachment_notices
  ADD COLUMN IF NOT EXISTS period_hours         INTEGER,
  ADD COLUMN IF NOT EXISTS printed_count        INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_printed_at      TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_printed_by_name VARCHAR(255);

-- Mobile court notices: 24 hours or 3 days to rectify, counted from service (photo of the signed receiving strip).
ALTER TABLE mobile_court_notices
  ADD COLUMN IF NOT EXISTS rectify_hours        INTEGER CHECK (rectify_hours IS NULL OR rectify_hours IN (24, 72)),
  ADD COLUMN IF NOT EXISTS served_at            TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS served_by_name       VARCHAR(255),
  ADD COLUMN IF NOT EXISTS receipt_media_id     BIGINT REFERENCES enforcement_media(id),
  ADD COLUMN IF NOT EXISTS printed_count        INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_printed_at      TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_printed_by_name VARCHAR(255);
