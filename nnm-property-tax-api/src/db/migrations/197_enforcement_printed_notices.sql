-- Encroachment / mobile court: a notice is generated as soon as a case is reported, issued in the name of the City
-- Manager and printed two to an A4 sheet (with receiving strips). The time given runs from when it is served.
-- A new attendance role, the Encroachment / Mobile Court Nodal, prints the notices for both modules.

-- The role rule is rebuilt from the role names it already lists, plus the new one (not edited in place).
DO $$
DECLARE roles text[];
BEGIN
  SELECT array_agg(DISTINCT m[1]) INTO roles
    FROM pg_constraint c, regexp_matches(pg_get_constraintdef(c.oid), '''([a-z_]+)''', 'g') m
   WHERE c.conrelid = 'attendance_users'::regclass AND c.conname = 'attendance_users_role_check';
  IF roles IS NULL OR 'enforcement_nodal' = ANY (roles) THEN RETURN; END IF;
  roles := roles || ARRAY['enforcement_nodal'];
  ALTER TABLE attendance_users DROP CONSTRAINT attendance_users_role_check;
  EXECUTE format('ALTER TABLE attendance_users ADD CONSTRAINT attendance_users_role_check CHECK (role IN (%s))',
                 (SELECT string_agg(quote_literal(r), ', ' ORDER BY r) FROM unnest(roles) r));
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
