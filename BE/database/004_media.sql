BEGIN;
SET LOCAL search_path = learning,pg_catalog;
-- The local R2 emulator has its own key prefix, outside the web root.
CREATE FUNCTION reserve_file(actor uuid, course uuid, usage_type text, data jsonb, storage_key text)
RETURNS jsonb LANGUAGE plpgsql SET search_path=learning,pg_catalog AS $$
DECLARE
    parent uuid:=(data->>'folderId')::uuid;
    segments text[]:=string_to_array(data->>'relativePath','/');
    pos int;
    sub uuid;
    result uploads;
BEGIN
    IF course IS NOT NULL THEN
        PERFORM require_course(actor,course,'contribute');
        IF parent IS NOT NULL AND NOT EXISTS(SELECT FROM live_folders WHERE course_id=course AND id=parent)
        THEN RAISE SQLSTATE 'P0422'; END IF;
        FOR pos IN 1..cardinality(segments)-1 LOOP
            SELECT id INTO sub FROM live_folders WHERE course_id=course AND parent_id IS NOT DISTINCT FROM parent
                AND lower(name)=lower(segments[pos]);
            IF sub IS NULL THEN
                INSERT INTO folders(course_id,parent_id,name) VALUES(course,parent,segments[pos]) RETURNING id INTO sub;
            END IF;
            parent:=sub;
        END LOOP;
    END IF;
    PERFORM require_quota(actor,(data->>'bytes')::bigint);
    INSERT INTO uploads(uploader_id,course_id,folder_id,purpose,object_key,bytes,mime_type,
        original_name,display_name,relative_path,expires_at)
    VALUES(actor,course,parent,usage_type,storage_key,(data->>'bytes')::bigint,data->>'mimeType',
        data->>'originalName',data->>'displayName',data->>'relativePath',now()+interval '15 minutes')
    RETURNING * INTO result;
    RETURN jsonb_build_object('id',result.id,'expiresAt',result.expires_at,'contentType',result.mime_type);
END $$;

CREATE FUNCTION finalize_file(actor uuid, ticket uuid) RETURNS jsonb LANGUAGE plpgsql SET search_path=learning,pg_catalog AS $$
DECLARE
    pending uploads;
    result uuid;
    blob_key uuid;
BEGIN
    SELECT * INTO pending FROM uploads WHERE id=ticket AND uploader_id=actor FOR UPDATE;
    IF NOT FOUND THEN RAISE SQLSTATE 'P0404'; END IF;
    IF pending.course_id IS NOT NULL THEN
        PERFORM require_course(actor,pending.course_id,'contribute');
        IF pending.folder_id IS NOT NULL AND NOT EXISTS(SELECT FROM live_folders WHERE id=pending.folder_id) THEN RAISE SQLSTATE 'P0404'; END IF;
    END IF;
    IF pending.asset_id IS NOT NULL THEN RETURN (SELECT dto FROM library_files WHERE id=pending.asset_id); END IF;
    IF pending.expires_at<=clock_timestamp() THEN RAISE SQLSTATE 'P0410'; END IF;
    INSERT INTO blobs(provider,object_key,bytes,mime_type) VALUES('r2',pending.object_key,pending.bytes,pending.mime_type)
        RETURNING id INTO blob_key;
    INSERT INTO assets(blob_id,uploader_id,course_id,folder_id,purpose,original_name,display_name,relative_path)
    VALUES(blob_key,actor,pending.course_id,pending.folder_id,pending.purpose,pending.original_name,pending.display_name,pending.relative_path)
    RETURNING id INTO result;
    UPDATE uploads SET asset_id=result WHERE id=ticket;
    RETURN (SELECT dto FROM library_files WHERE id=result);
END $$;

CREATE FUNCTION accessible_file(actor uuid, item uuid, download_file boolean)
RETURNS SETOF library_files LANGUAGE sql STABLE SET search_path=learning,pg_catalog AS $$
    SELECT f.* FROM library_files f
    LEFT JOIN course_access ac ON ac.course_id=f.course_id AND ac.user_id=actor
    WHERE f.id=item AND (
        (f.course_id IS NULL AND f.uploader_id=actor)
        OR (ac.course_id IS NOT NULL AND (NOT download_file OR ac.can_download)
            AND (ac.can_contribute OR EXISTS (
                SELECT FROM resources r JOIN published_catalog pc ON pc.activity_id=r.activity_id
                WHERE r.asset_id=f.id AND NOT r.question_only
            ) OR EXISTS (SELECT FROM courses WHERE id=f.course_id AND cover_id=f.id)))
    )
$$;
COMMIT;
