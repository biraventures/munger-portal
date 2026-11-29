-- The Sanitation Officer and the APSWMO are the same officer: the sanitation_officer attendance role is merged into
-- apswmo. Existing Sanitation Officer logins become APSWMO logins (same username and password) and keep all their work
-- (attendance, face review, staff, reports) next to the APSWMO's (mobile court, website documents, ...).

UPDATE attendance_users SET role = 'apswmo' WHERE role = 'sanitation_officer';

-- Every other record that names the role (who decided / reviewed something) is moved over.
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT table_name, column_name FROM information_schema.columns
     WHERE table_schema = current_schema() AND table_name <> 'attendance_users'
       AND data_type IN ('text', 'character varying') AND column_name LIKE '%role%'
       AND COALESCE(character_maximum_length, 1000) >= length('sanitation_officer')
       AND table_name IN (SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE')
  LOOP
    EXECUTE format('UPDATE %I SET %I = %L WHERE %I = %L', c.table_name, c.column_name, 'apswmo', c.column_name, 'sanitation_officer');
  END LOOP;
END $$;

-- The role is no longer allowed for new logins: the rule is rebuilt from the role names it lists, without this one.
DO $$
DECLARE roles text[];
BEGIN
  SELECT array_agg(DISTINCT m[1]) INTO roles
    FROM pg_constraint c, regexp_matches(pg_get_constraintdef(c.oid), '''([a-z_]+)''', 'g') m
   WHERE c.conrelid = 'attendance_users'::regclass AND c.conname = 'attendance_users_role_check';
  IF roles IS NULL OR NOT ('sanitation_officer' = ANY (roles)) THEN RETURN; END IF;
  roles := array_remove(roles, 'sanitation_officer');
  ALTER TABLE attendance_users DROP CONSTRAINT attendance_users_role_check;
  EXECUTE format('ALTER TABLE attendance_users ADD CONSTRAINT attendance_users_role_check CHECK (role IN (%s))',
                 (SELECT string_agg(quote_literal(r), ', ' ORDER BY r) FROM unnest(roles) r));
END $$;
