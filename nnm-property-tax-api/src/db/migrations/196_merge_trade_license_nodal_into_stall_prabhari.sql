-- The Stall Prabhari is also the Trade Licence Nodal: the separate trade_license_nodal role is merged into stall_prabhari.
-- Existing Trade Licence Nodal logins become Stall Prabhari logins (same username and password), and every record that
-- names the role - an application waiting at that stage, its history, who printed a notice - is moved over.

UPDATE admins SET role = 'stall_prabhari' WHERE role = 'trade_license_nodal';

DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT table_name, column_name FROM information_schema.columns
     WHERE table_schema = current_schema() AND table_name <> 'admins'
       AND data_type IN ('text', 'character varying') AND (column_name LIKE '%role%' OR column_name LIKE '%stage%')
       AND COALESCE(character_maximum_length, 1000) >= length('trade_license_nodal')
       AND table_name IN (SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE')
  LOOP
    EXECUTE format('UPDATE %I SET %I = %L WHERE %I = %L', c.table_name, c.column_name, 'stall_prabhari', c.column_name, 'trade_license_nodal');
  END LOOP;
END $$;

-- The role is no longer allowed for new logins: the rule is rebuilt from the role names it lists, without this one.
DO $$
DECLARE roles text[];
BEGIN
  SELECT array_agg(DISTINCT m[1]) INTO roles
    FROM pg_constraint c, regexp_matches(pg_get_constraintdef(c.oid), '''([a-z_]+)''', 'g') m
   WHERE c.conrelid = 'admins'::regclass AND c.conname = 'admins_role_check';
  IF roles IS NULL OR NOT ('trade_license_nodal' = ANY (roles)) THEN RETURN; END IF;
  roles := array_remove(roles, 'trade_license_nodal');
  ALTER TABLE admins DROP CONSTRAINT admins_role_check;
  EXECUTE format('ALTER TABLE admins ADD CONSTRAINT admins_role_check CHECK (role IN (%s))',
                 (SELECT string_agg(quote_literal(r), ', ' ORDER BY r) FROM unnest(roles) r));
END $$;
