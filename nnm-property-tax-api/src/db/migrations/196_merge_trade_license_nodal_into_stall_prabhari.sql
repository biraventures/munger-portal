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

-- The role is no longer allowed for new logins.
DO $$
DECLARE def text;
BEGIN
  SELECT pg_get_constraintdef(oid) INTO def FROM pg_constraint WHERE conrelid = 'admins'::regclass AND conname = 'admins_role_check';
  IF def IS NOT NULL AND position('trade_license_nodal' IN def) > 0 THEN
    def := regexp_replace(def, '''trade_license_nodal''(::character varying)?(::text)?,\s*', '');
    def := regexp_replace(def, ',\s*''trade_license_nodal''(::character varying)?(::text)?', '');
    EXECUTE 'ALTER TABLE admins DROP CONSTRAINT admins_role_check';
    EXECUTE 'ALTER TABLE admins ADD CONSTRAINT admins_role_check ' || def;
  END IF;
END $$;
