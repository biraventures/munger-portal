-- MIG Surveyor: an extra surveyor whose only work is surveying the old (MIG) holdings and entering their details, in
-- the wards given to him. Regular Tax Surveyors survey the MIG holdings of their own wards too.

-- The role rule is rebuilt from the role names it already lists (the stored text can wrap each name differently, so it
-- is not edited in place). This also finishes migration 196: trade_license_nodal is no longer a role.
DO $$
DECLARE roles text[];
BEGIN
  SELECT array_agg(DISTINCT m[1]) INTO roles
    FROM pg_constraint c, regexp_matches(pg_get_constraintdef(c.oid), '''([a-z_]+)''', 'g') m
   WHERE c.conrelid = 'admins'::regclass AND c.conname = 'admins_role_check';
  IF roles IS NULL THEN RETURN; END IF;
  roles := array_remove(array_remove(roles, 'trade_license_nodal'), 'mig_surveyor') || ARRAY['mig_surveyor'];
  ALTER TABLE admins DROP CONSTRAINT admins_role_check;
  EXECUTE format('ALTER TABLE admins ADD CONSTRAINT admins_role_check CHECK (role IN (%s))',
                 (SELECT string_agg(quote_literal(r), ', ' ORDER BY r) FROM unnest(roles) r));
END $$;

-- The wards each MIG Surveyor works in, given by the Municipal Commissioner. Unlike a Tax Surveyor's wards, a ward can
-- have several MIG Surveyors (and its Tax Surveyor as well) - there are many old holdings to survey.
CREATE TABLE IF NOT EXISTS mig_surveyor_wards (
  ward              VARCHAR(16)  NOT NULL,
  surveyor_username VARCHAR(100) NOT NULL,
  assigned_by       VARCHAR(255),
  assigned_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
  PRIMARY KEY (ward, surveyor_username)
);
CREATE INDEX IF NOT EXISTS idx_mig_surveyor_wards_user ON mig_surveyor_wards (surveyor_username);
