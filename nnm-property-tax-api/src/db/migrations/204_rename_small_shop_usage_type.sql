-- The usage type "shops(less than 250 sq ft)" (factor 0.8) is renamed "cottage industry/shop(upto 500 sq ft)/Godown(below
-- 1000 sq ft)". The name is stored as written on floors, trade licence applications, change requests in progress and
-- their snapshots, so every text column holding exactly the old name, and every JSON value with it, is moved over.

DO $$
DECLARE
  old_name text := 'shops(less than 250 sq ft)';
  new_name text := 'cottage industry/shop(upto 500 sq ft)/Godown(below 1000 sq ft)';
  c record;
BEGIN
  FOR c IN
    SELECT col.table_name, col.column_name, col.data_type
      FROM information_schema.columns col
      JOIN information_schema.tables t ON t.table_schema = col.table_schema AND t.table_name = col.table_name AND t.table_type = 'BASE TABLE'
     WHERE col.table_schema = current_schema()
       AND (col.data_type IN ('json', 'jsonb')
            OR (col.data_type IN ('text', 'character varying') AND COALESCE(col.character_maximum_length, 1000) >= length(new_name)))
  LOOP
    IF c.data_type IN ('json', 'jsonb') THEN
      EXECUTE format('UPDATE %I SET %I = replace(%I::text, %L, %L)::%s WHERE %I::text LIKE %L',
                     c.table_name, c.column_name, c.column_name, to_json(old_name)::text, to_json(new_name)::text, c.data_type,
                     c.column_name, '%' || to_json(old_name)::text || '%');
    ELSE
      EXECUTE format('UPDATE %I SET %I = %L WHERE %I = %L', c.table_name, c.column_name, new_name, c.column_name, old_name);
    END IF;
  END LOOP;
END $$;
