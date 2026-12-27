BEGIN;
SET LOCAL search_path=learning,pg_catalog;

-- Folders and assets inherit deletion of an ancestor.
CREATE OR REPLACE VIEW live_folders AS
WITH RECURSIVE tree AS (
    SELECT * FROM folders WHERE parent_id IS NULL AND trash_id IS NULL
    UNION ALL
    SELECT f.* FROM folders f JOIN tree t ON f.parent_id=t.id WHERE f.trash_id IS NULL
) SELECT * FROM tree;

CREATE OR REPLACE VIEW library_files AS
SELECT a.*,b.bytes,b.mime_type,b.object_key,b.provider,
    jsonb_build_object('id',a.id,'uploaderId',a.uploader_id,'folderId',a.folder_id,
        'displayName',a.display_name,'originalName',a.original_name,'relativePath',a.relative_path,
        'mimeType',b.mime_type,'bytes',b.bytes,'provider',b.provider) AS dto
FROM assets a JOIN blobs b ON b.id=a.blob_id
WHERE a.trash_id IS NULL AND (a.folder_id IS NULL OR EXISTS(SELECT FROM live_folders f WHERE f.id=a.folder_id));

CREATE OR REPLACE VIEW grant_details AS
SELECT g.course_id,g.user_id,jsonb_build_object(
    'user',jsonb_build_object('id',u.id,'username',u.username,'fullName',u.full_name),
    'permissions',array_remove(ARRAY['viewer',CASE WHEN g.can_edit THEN 'editor' END,
        CASE WHEN g.can_contribute THEN 'contributor' END,CASE WHEN g.can_download THEN 'download' END,
        CASE WHEN g.can_duplicate THEN 'duplicate' END],null)) dto
FROM course_grants g JOIN users u ON u.id=g.user_id;

CREATE OR REPLACE FUNCTION usage_summary(actor uuid) RETURNS jsonb LANGUAGE sql STABLE SET search_path=learning,pg_catalog AS $$
 SELECT jsonb_build_object(
   'personal',jsonb_build_object('usedBytes',coalesce(sum(used_bytes) FILTER(WHERE uploader_id=actor),0),
       'reservedBytes',coalesce(sum(reserved_bytes) FILTER(WHERE uploader_id=actor),0),'limitBytes',1000000000),
   'system',jsonb_build_object('usedBytes',coalesce(sum(used_bytes),0),'reservedBytes',coalesce(sum(reserved_bytes),0),'limitBytes',9000000000))
 FROM storage_usage
$$;

CREATE OR REPLACE FUNCTION require_quota(actor uuid,requested bigint) RETURNS void LANGUAGE plpgsql SET search_path=learning,pg_catalog AS $$
DECLARE usage jsonb;
BEGIN
    PERFORM pg_advisory_xact_lock(44001);
    usage:=usage_summary(actor);
    IF EXISTS(SELECT FROM jsonb_each(usage) WHERE (value->>'usedBytes')::bigint+
        (value->>'reservedBytes')::bigint+requested>(value->>'limitBytes')::bigint)
    THEN RAISE SQLSTATE 'P0429'; END IF;
END $$;

CREATE OR REPLACE FUNCTION require_course(actor uuid, course uuid, needed text) RETURNS void LANGUAGE plpgsql SET search_path=learning,pg_catalog AS $$
DECLARE rights course_access;
BEGIN
    PERFORM 1 FROM courses WHERE id=course AND trash_id IS NULL AND purged_at IS NULL FOR UPDATE;
    SELECT * INTO rights FROM course_access WHERE course_id=course AND user_id=actor;
    IF NOT FOUND THEN RAISE SQLSTATE 'P0404'; END IF;
    IF NOT (CASE needed WHEN 'owner' THEN rights.is_owner WHEN 'edit' THEN rights.can_edit
       WHEN 'contribute' THEN rights.can_contribute WHEN 'duplicate' THEN rights.can_duplicate
       WHEN 'download' THEN rights.can_download WHEN 'view' THEN true ELSE false END)
    THEN RAISE SQLSTATE 'P0403'; END IF;
END $$;

CREATE OR REPLACE FUNCTION library_edit(actor uuid, course uuid, op text, item uuid, data jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path=learning,pg_catalog AS $$
DECLARE
    dest uuid;
    term text:=lower(data->>'q');
BEGIN
    IF op='BrowseLibrary' THEN
        dest:=nullif(data->>'folderId','')::uuid;
        IF dest IS NOT NULL AND NOT EXISTS(SELECT FROM live_folders WHERE id=dest AND course_id=course)
        THEN RAISE SQLSTATE 'P0404'; END IF;
        RETURN jsonb_build_object(
            'folders',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'parentId',parent_id) ORDER BY lower(name)),'[]')
                FROM live_folders WHERE course_id=course AND parent_id IS NOT DISTINCT FROM dest AND strpos(lower(name),term)>0),
            'files',(SELECT coalesce(jsonb_agg(dto ORDER BY lower(display_name),id),'[]') FROM library_files
                WHERE course_id=course AND folder_id IS NOT DISTINCT FROM dest AND strpos(lower(display_name),term)>0));
    END IF;
    IF op IN ('CreateFolder','EditFolder','EditAsset') THEN
        dest:=coalesce(data->>'parentId',data->>'folderId')::uuid;
        IF dest IS NOT NULL AND NOT EXISTS(SELECT FROM live_folders WHERE id=dest AND course_id=course)
        THEN RAISE SQLSTATE 'P0422'; END IF;
        IF op='EditAsset' THEN
            UPDATE assets SET display_name=data->>'displayName',folder_id=dest WHERE id=item;
            RETURN (SELECT dto FROM library_files WHERE id=item);
        END IF;
        IF op='CreateFolder' THEN
            INSERT INTO folders(course_id,parent_id,name) VALUES(course,dest,data->>'name') RETURNING id INTO item;
        ELSE
            IF EXISTS(WITH RECURSIVE path AS (SELECT id,parent_id FROM folders WHERE id=dest
                UNION SELECT f.id,f.parent_id FROM folders f JOIN path p ON f.id=p.parent_id)
                SELECT FROM path WHERE id=item) THEN RAISE SQLSTATE 'P0409'; END IF;
            UPDATE folders SET parent_id=dest,name=data->>'name' WHERE id=item;
        END IF;
        RETURN (SELECT jsonb_build_object('id',id,'name',name,'parentId',parent_id) FROM folders WHERE id=item);
    END IF;
    RAISE SQLSTATE 'P0422';
END $$;

CREATE OR REPLACE FUNCTION edit_content(actor uuid, op text, target uuid, data jsonb, other_id uuid)
RETURNS jsonb LANGUAGE plpgsql SET search_path=learning,pg_catalog AS $$
DECLARE
    course uuid;
    owner_uid uuid;
    item uuid:=target;
    parent uuid;
    previous uuid;
    dest uuid;
    recipient uuid;
    tab text;
    parent_col text;
    target_kind text;
    item_name text;
    item_order integer;
    desired integer;
    row_count_out integer;
    entry trash;
    ref jsonb;
    resource_order integer:=0;
    resource_key uuid;
    asset_key uuid;
    kept uuid[]:='{}';
    rights jsonb:=data->'permissions';
    title_input text:=btrim(data->>'title');
    meta jsonb;
BEGIN
    IF op='GetUsage' THEN RETURN usage_summary(actor); END IF;
    IF op='ListTrash' THEN
        RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'kind',kind,'name',name,
            'deletedAt',deleted_at,'restoreUntil',restore_until) ORDER BY deleted_at DESC),'[]')
            FROM trash WHERE owner_id=actor AND restore_until>now());
    END IF;
    IF op='RestoreItem' THEN
        SELECT * INTO entry FROM trash WHERE id=target AND owner_id=actor FOR UPDATE;
        IF NOT FOUND THEN RAISE SQLSTATE 'P0404'; END IF;
        IF entry.restore_until<=now() THEN RAISE SQLSTATE 'P0410'; END IF;
        item:=entry.target_id;
        target_kind:=entry.kind;
    ELSIF op='MoveItem' THEN
        item:=(data->>'itemId')::uuid;
        target_kind:=data->>'kind';
    ELSIF op='CreateLesson' THEN target_kind:='chapter';
    ELSIF op='CreateActivity' THEN target_kind:='lesson';
    ELSIF op IN ('EditChapter','DeleteChapter') THEN target_kind:='chapter';
    ELSIF op IN ('EditLesson','DeleteLesson') THEN target_kind:='lesson';
    ELSIF op IN ('EditActivity','DeleteActivity') THEN target_kind:='activity';
    ELSIF op IN ('EditFolder','DeleteFolder') THEN target_kind:='folder';
    ELSIF op IN ('EditAsset','DeleteAsset') THEN target_kind:='asset';
    ELSE target_kind:='course';
    END IF;
    tab:=CASE target_kind WHEN 'course' THEN 'courses' WHEN 'chapter' THEN 'chapters'
      WHEN 'lesson' THEN 'lessons' WHEN 'activity' THEN 'activities' WHEN 'folder' THEN 'folders'
      WHEN 'asset' THEN 'assets' END;
    IF tab IS NULL THEN RAISE SQLSTATE 'P0422'; END IF;

    IF op='CreateCourse' THEN
        INSERT INTO courses(owner_id,title,category) VALUES(actor,title_input,data->>'category') RETURNING id INTO item;
    END IF;
    IF tab='courses' THEN course:=item;
    ELSE EXECUTE format('SELECT course_id FROM %I WHERE id=$1',tab) INTO course USING item;
    END IF;
    IF course IS NULL THEN
        IF tab='assets' AND op IN ('DeleteAsset','RestoreItem') AND EXISTS(
            SELECT FROM assets WHERE id=item AND uploader_id=actor AND course_id IS NULL)
        THEN owner_uid:=actor;
        ELSE RAISE SQLSTATE 'P0404'; END IF;
    ELSE
        SELECT owner_id INTO owner_uid FROM courses WHERE id=course FOR UPDATE;
        IF op='RestoreItem' THEN
            IF owner_uid<>actor THEN RAISE SQLSTATE 'P0403'; END IF;
        ELSE
            PERFORM require_course(actor,course,CASE
                WHEN op='SetFlags' THEN 'view'
                WHEN op IN ('BrowseLibrary','CreateFolder') THEN 'contribute'
                WHEN tab='courses' AND op<>'CreateChapter' THEN 'owner'
                WHEN op='MoveItem' THEN 'owner' ELSE 'edit' END);
        END IF;
    END IF;
    IF op='RestoreItem' THEN
        EXECUTE format('UPDATE %I SET trash_id=NULL WHERE id=$1 AND trash_id=$2',tab) USING item,target;
            GET DIAGNOSTICS row_count_out = ROW_COUNT;
        IF row_count_out=0 THEN RAISE SQLSTATE 'P0404'; END IF;
        DELETE FROM trash WHERE id=target;
        RETURN NULL;
    END IF;
    IF tab='chapters' AND NOT EXISTS(SELECT FROM chapters WHERE id=item AND trash_id IS NULL AND purged_at IS NULL)
      OR tab='lessons' AND NOT EXISTS(SELECT FROM lessons l JOIN chapters ch ON ch.id=l.chapter_id WHERE l.id=item AND l.trash_id IS NULL AND ch.trash_id IS NULL AND l.purged_at IS NULL AND ch.purged_at IS NULL)
      OR tab='activities' AND NOT EXISTS(SELECT FROM activities a JOIN lessons l ON l.id=a.lesson_id JOIN chapters ch ON ch.id=l.chapter_id
              WHERE a.id=item AND a.trash_id IS NULL AND l.trash_id IS NULL AND ch.trash_id IS NULL AND a.purged_at IS NULL AND l.purged_at IS NULL AND ch.purged_at IS NULL)
      OR tab='folders' AND NOT EXISTS(SELECT FROM live_folders WHERE id=item)
      OR tab='assets' AND NOT EXISTS(SELECT FROM library_files WHERE id=item)
    THEN RAISE SQLSTATE 'P0404'; END IF;

    IF op LIKE 'Delete%' THEN
        IF tab='activities' AND EXISTS(SELECT FROM activities a JOIN lessons l ON l.id=a.lesson_id
             WHERE a.id=item AND l.status='published' AND NOT EXISTS(
                 SELECT FROM activities x WHERE x.lesson_id=l.id AND x.id<>item AND x.trash_id IS NULL AND x.purged_at IS NULL))
        THEN RAISE SQLSTATE 'P0409'; END IF;
        EXECUTE format('SELECT %I FROM %I WHERE id=$1 FOR UPDATE',
             CASE tab WHEN 'folders' THEN 'name' WHEN 'assets' THEN 'display_name' ELSE 'title' END,tab) INTO item_name USING item;
        INSERT INTO trash(owner_id,actor_id,kind,target_id,name) VALUES(owner_uid,actor,target_kind,item,item_name) RETURNING id INTO dest;
        EXECUTE format('UPDATE %I SET trash_id=$1 WHERE id=$2 AND trash_id IS NULL',tab) USING dest,item;
        RETURN NULL;
    END IF;

    CASE op
    WHEN 'CreateCourse','EditCourse' THEN
        IF data->>'coverId' IS NOT NULL AND NOT EXISTS(SELECT FROM library_files
             WHERE course_id=course AND id=(data->>'coverId')::uuid AND mime_type LIKE 'image/%') THEN RAISE SQLSTATE 'P0422'; END IF;
        SELECT coalesce(jsonb_object_agg(key,value),'{}') INTO meta FROM jsonb_each(data)
            WHERE key IN ('summary','description','instructor','entryScore','estimatedDays');
        UPDATE courses SET title=title_input,category=data->>'category',template=coalesce(data->>'template','standard'),
           cover_id=(data->>'coverId')::uuid,level=data->>'level',target_score=(data->>'targetScore')::int,
           skills=ARRAY(SELECT jsonb_array_elements_text(data->'skills')),
           certificates=ARRAY(SELECT jsonb_array_elements_text(data->'certificates')),
           categories=ARRAY(SELECT jsonb_array_elements_text(data->'categories')),
           tags=ARRAY(SELECT jsonb_array_elements_text(data->'tags')),details=meta
        WHERE id=course;
    WHEN 'SetVisibility' THEN
        UPDATE courses SET visibility=data->>'visibility' WHERE id=course;
        IF data->>'visibility'='private' THEN DELETE FROM course_grants WHERE course_id=course; END IF;
    WHEN 'SetFlags' THEN
        INSERT INTO course_members(user_id,course_id,favorite,archived)
        VALUES(actor,course,(data->>'favorite')::boolean,(data->>'archived')::boolean)
        ON CONFLICT(user_id,course_id) DO UPDATE SET favorite=excluded.favorite,archived=excluded.archived;
    WHEN 'SetGrant','ListGrants','RevokeGrant' THEN
        IF op='RevokeGrant' THEN
            DELETE FROM course_grants WHERE course_id=course AND user_id=other_id;
            RETURN NULL;
        END IF;
        IF op='SetGrant' THEN
            SELECT id INTO recipient FROM users WHERE
                lower(CASE WHEN strpos(data->>'recipient','@')>0 THEN email ELSE username END)=lower(trim(data->>'recipient'));
            IF recipient IS NULL THEN RAISE SQLSTATE 'P0404'; END IF;
            IF recipient=actor THEN RAISE SQLSTATE 'P0422'; END IF;
            INSERT INTO course_grants(course_id,user_id,can_edit,can_contribute,can_download,can_duplicate)
                VALUES(course,recipient,rights?'editor',rights?'contributor',rights?'download',rights?'duplicate')
                ON CONFLICT(course_id,user_id) DO UPDATE SET can_edit=excluded.can_edit,can_contribute=excluded.can_contribute,
                    can_download=excluded.can_download,can_duplicate=excluded.can_duplicate;
            RETURN (SELECT dto FROM grant_details WHERE course_id=course AND user_id=recipient);
        END IF;
        RETURN (SELECT coalesce(jsonb_agg(dto ORDER BY user_id),'[]') FROM grant_details WHERE course_id=course);
    WHEN 'CreateChapter','EditChapter' THEN
        IF op='CreateChapter' THEN
            INSERT INTO chapters(course_id,title,ordinal)
            SELECT course,title_input,coalesce(max(ordinal),-1)+1 FROM chapters WHERE course_id=course RETURNING id INTO item;
        ELSE UPDATE chapters SET title=title_input WHERE id=item; END IF;
    WHEN 'CreateLesson','EditLesson' THEN
        IF op='CreateLesson' THEN
            INSERT INTO lessons(course_id,chapter_id,title,ordinal)
            SELECT course,target,title_input,coalesce(max(ordinal),-1)+1 FROM lessons WHERE chapter_id=target RETURNING id INTO item;
        END IF;
        IF data->>'status'='published' AND NOT EXISTS(SELECT FROM activities WHERE lesson_id=item AND trash_id IS NULL AND purged_at IS NULL)
            THEN RAISE SQLSTATE 'P0409'; END IF;
        UPDATE lessons SET title=title_input,status=data->>'status',day_number=(data->>'day')::int,allow_manual=(data->>'allowManual')::boolean WHERE id=item;
    WHEN 'CreateActivity','EditActivity' THEN
        IF op='CreateActivity' THEN
            INSERT INTO activities(course_id,lesson_id,title,kind,ordinal)
            SELECT course,target,title_input,data->>'type',coalesce(max(ordinal),-1)+1 FROM activities WHERE lesson_id=target RETURNING id INTO item;
        ELSIF EXISTS(SELECT FROM activities WHERE id=item AND kind<>data->>'type') THEN RAISE SQLSTATE 'P0409';
        END IF;
        UPDATE activities SET title=title_input,required=(data->>'required')::boolean,estimated_seconds=(data->>'estimatedSeconds')::int,
            body=data->>'text',cues=coalesce(data->'cues','[]'),min_watch=(data->>'minWatchPercent')::numeric,
            min_score=(data->>'minScorePercent')::numeric WHERE id=item;
        IF data->>'type'='ACT08' THEN
            INSERT INTO decks(activity_id,title) VALUES(item,title_input) ON CONFLICT(activity_id) DO UPDATE SET title=excluded.title;
        END IF;
        FOR ref IN SELECT jsonb_array_elements(data->'resources') LOOP
            asset_key:=(ref->>'assetId')::uuid;
            IF asset_key IS NOT NULL AND NOT EXISTS(SELECT FROM library_files WHERE id=asset_key AND course_id=course
                AND CASE ref->>'kind' WHEN 'pdf' THEN mime_type='application/pdf' WHEN 'audio' THEN mime_type LIKE 'audio/%' ELSE mime_type LIKE 'image/%' END)
            THEN RAISE SQLSTATE 'P0422'; END IF;
            resource_key:=(ref->>'resourceId')::uuid;
            IF resource_key IS NOT NULL THEN
                IF op='CreateActivity' OR resource_key=ANY(kept) THEN RAISE SQLSTATE 'P0422'; END IF;
                UPDATE resources SET title=ref->>'title',ordinal=resource_order,duration_seconds=(ref->>'durationSeconds')::integer
                WHERE id=resource_key AND activity_id=item AND NOT question_only AND kind=ref->>'kind'
                  AND asset_id IS NOT DISTINCT FROM asset_key AND external_url IS NOT DISTINCT FROM (ref->>'url')
                  AND youtube_id IS NOT DISTINCT FROM (ref->>'youtubeId');
                IF NOT FOUND THEN RAISE SQLSTATE 'P0422'; END IF;
            ELSE
                INSERT INTO resources(course_id,activity_id,ordinal,title,kind,asset_id,youtube_id,external_url,duration_seconds)
                VALUES(course,item,resource_order,ref->>'title',ref->>'kind',asset_key,ref->>'youtubeId',ref->>'url',
                    (ref->>'durationSeconds')::integer) RETURNING id INTO resource_key;
            END IF;
            kept:=array_append(kept,resource_key);
            resource_order:=resource_order+1;
        END LOOP;
        DELETE FROM resources WHERE activity_id=item AND NOT question_only AND NOT (id=ANY(kept));
    WHEN 'MoveItem' THEN
        dest:=(data->>'parentId')::uuid;
        desired:=(data->>'index')::int;
        parent_col:=CASE tab WHEN 'chapters' THEN 'course_id' WHEN 'lessons' THEN 'chapter_id' ELSE 'lesson_id' END;
        IF tab='chapters' AND dest<>course OR tab='lessons' AND NOT EXISTS(SELECT FROM chapters WHERE id=dest AND course_id=course AND trash_id IS NULL AND purged_at IS NULL)
           OR tab='activities' AND NOT EXISTS(SELECT FROM lessons l JOIN chapters ch ON ch.id=l.chapter_id WHERE l.id=dest AND l.course_id=course AND l.trash_id IS NULL AND ch.trash_id IS NULL AND ch.purged_at IS NULL AND l.purged_at IS NULL)
           THEN RAISE SQLSTATE 'P0422'; END IF;
        EXECUTE format('SELECT %I,ordinal FROM %I WHERE id=$1 AND course_id=$2',parent_col,tab) INTO previous,item_order USING item,target;
        IF previous IS NULL THEN RAISE SQLSTATE 'P0404'; END IF;
        IF tab='activities' AND previous<>dest AND EXISTS(SELECT FROM lessons WHERE id=previous AND status='published')
           AND NOT EXISTS(SELECT FROM activities WHERE lesson_id=previous AND id<>item AND trash_id IS NULL AND purged_at IS NULL)
           THEN RAISE SQLSTATE 'P0409'; END IF;
        EXECUTE format('SELECT count(*) FROM %I WHERE %I=$1 AND id<>$2 AND trash_id IS NULL AND purged_at IS NULL',tab,parent_col)
            INTO row_count_out USING dest,item;
        IF desired>row_count_out THEN RAISE SQLSTATE 'P0422'; END IF;
        EXECUTE format('WITH ranks AS (SELECT id,row_number() OVER(ORDER BY trash_id IS NOT NULL OR purged_at IS NOT NULL,ordinal)-1 AS n
            FROM %I WHERE %I=$1 AND id<>$2) UPDATE %I t SET ordinal=CASE WHEN n>=$3 THEN n+1 ELSE n END FROM ranks WHERE t.id=ranks.id',
            tab,parent_col,tab) USING dest,item,desired;
        EXECUTE format('UPDATE %I SET %I=$1,ordinal=$2 WHERE id=$3',tab,parent_col) USING dest,desired,item;
        RETURN NULL;
    ELSE
        RETURN library_edit(actor,course,op,item,data);
    END CASE;
    RETURN to_jsonb(item);
END $$;
COMMIT;
