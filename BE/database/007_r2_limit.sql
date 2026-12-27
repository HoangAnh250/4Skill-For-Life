BEGIN;
SET LOCAL search_path=learning,pg_catalog;

-- Count each physical key once, including unfinished uploads that may already exist on R2.
CREATE FUNCTION check_r2_capacity() RETURNS trigger LANGUAGE plpgsql
SET search_path=learning,pg_catalog AS $$
DECLARE occupied numeric;
BEGIN
    IF NEW.object_key NOT LIKE 'files/%' THEN RETURN NEW; END IF;
    PERFORM pg_advisory_xact_lock(44001);
    SELECT coalesce(sum(bytes),0) INTO occupied FROM (
        SELECT bytes FROM blobs WHERE provider='r2' AND object_key LIKE 'files/%'
        UNION ALL
        SELECT u.bytes FROM uploads u WHERE u.object_key LIKE 'files/%'
        AND NOT EXISTS (SELECT FROM blobs b WHERE b.provider='r2' AND b.object_key=u.object_key)
    ) objects;
    IF occupied + NEW.bytes > 9500000000 THEN
        RAISE SQLSTATE 'P0429';
    END IF;
    RETURN NEW;
END $$;

CREATE TRIGGER r2_capacity BEFORE INSERT ON uploads
FOR EACH ROW EXECUTE FUNCTION check_r2_capacity();
COMMIT;
