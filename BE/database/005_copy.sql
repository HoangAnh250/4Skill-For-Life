BEGIN;
SET LOCAL search_path=learning,pg_catalog;

CREATE FUNCTION copy_course(actor uuid, source_course uuid) RETURNS uuid LANGUAGE plpgsql
SET search_path=learning,pg_catalog AS $$
DECLARE
    dest uuid:=gen_random_uuid();
    ids jsonb:='{}';
    current_key uuid;
    allowed_edit boolean;
    src courses;
    ch chapters;
    ls lessons;
    act activities;
    r resources;
    paper papers;
    question questions;
    asset assets;
    asset_ids uuid[];
    needed bigint;
BEGIN
    PERFORM require_course(actor,source_course,'duplicate');
    SELECT can_edit INTO allowed_edit FROM course_access WHERE user_id=actor AND course_id=source_course;
    SELECT * INTO src FROM courses WHERE id=source_course;
    -- Resolve immutable content first. IDs belonging to the learner never enter the map.
    SELECT coalesce(jsonb_object_agg(x.id::text,gen_random_uuid()),'{}') INTO ids
    FROM (
        SELECT c.id FROM chapters c WHERE c.course_id=source_course AND c.trash_id IS NULL AND c.purged_at IS NULL
        UNION ALL SELECT l.id FROM lessons l JOIN chapters ch0 ON ch0.id=l.chapter_id
            WHERE l.course_id=source_course AND ch0.trash_id IS NULL AND ch0.purged_at IS NULL
              AND l.trash_id IS NULL AND l.purged_at IS NULL AND (allowed_edit OR l.status='published')
        UNION ALL SELECT a.id FROM activities a JOIN lessons ll ON ll.id=a.lesson_id JOIN chapters cc ON cc.id=ll.chapter_id
            WHERE a.course_id=source_course AND cc.trash_id IS NULL AND cc.purged_at IS NULL
               AND ll.trash_id IS NULL AND ll.purged_at IS NULL AND (allowed_edit OR ll.status='published')
               AND a.trash_id IS NULL AND a.purged_at IS NULL
    ) x;
    SELECT ids || coalesce(jsonb_object_agg(id::text,gen_random_uuid()),'{}') INTO ids
    FROM (SELECT DISTINCT ON (activity_id) id FROM papers WHERE ids?activity_id::text ORDER BY activity_id,revision DESC) latest;
    SELECT ids || coalesce(jsonb_object_agg(id::text,gen_random_uuid()),'{}') INTO ids FROM questions WHERE ids?paper_id::text;
    SELECT ids || coalesce(jsonb_object_agg(id::text,gen_random_uuid()),'{}') INTO ids FROM resources
      WHERE ids?activity_id::text AND (NOT question_only OR EXISTS(
        SELECT FROM question_resources qr WHERE qr.resource_id=resources.id AND ids?qr.question_id::text));
    SELECT array_remove(array_agg(DISTINCT f),null) INTO asset_ids FROM (
        SELECT src.cover_id f UNION ALL SELECT asset_id FROM resources WHERE ids?id::text
        UNION ALL SELECT unnest(ARRAY[audio_id,image_id]) FROM cards WHERE ids?deck_id::text AND trash_id IS NULL
    ) files;
    SELECT coalesce(sum(bytes) FILTER(WHERE provider='r2'),0) INTO needed FROM library_files WHERE id=ANY(asset_ids) AND course_id=source_course;
    IF (SELECT count(*) FROM library_files WHERE id=ANY(asset_ids) AND course_id=source_course)<>cardinality(asset_ids)
    THEN RAISE SQLSTATE 'P0409'; END IF;
    PERFORM require_quota(actor,needed);
    src.id:=dest; src.owner_id:=actor; src.visibility:='private'; src.created_at:=now(); src.cover_id:=null;
    INSERT INTO courses SELECT src.*;
    FOR asset IN SELECT * FROM assets WHERE id=ANY(asset_ids) LOOP
        current_key:=asset.id;
        asset.id:=gen_random_uuid(); asset.course_id:=dest; asset.uploader_id:=actor; asset.folder_id:=null;
        INSERT INTO assets SELECT asset.*;
        ids:=ids || jsonb_build_object(current_key::text,asset.id);
    END LOOP;
    UPDATE courses SET cover_id=(ids->>original.cover_id::text)::uuid FROM courses original
        WHERE courses.id=dest AND original.id=source_course;
    FOR ch IN SELECT * FROM chapters WHERE ids?id::text LOOP
        ch.id:=(ids->>ch.id::text)::uuid; ch.course_id:=dest;
        INSERT INTO chapters SELECT ch.*;
    END LOOP;
    FOR ls IN SELECT * FROM lessons WHERE ids?id::text LOOP
        ls.id:=(ids->>ls.id::text)::uuid; ls.course_id:=dest; ls.chapter_id:=(ids->>ls.chapter_id::text)::uuid;
        INSERT INTO lessons SELECT ls.*;
    END LOOP;
    FOR act IN SELECT * FROM activities WHERE ids?id::text LOOP
        act.id:=(ids->>act.id::text)::uuid; act.course_id:=dest; act.lesson_id:=(ids->>act.lesson_id::text)::uuid;
        INSERT INTO activities SELECT act.*;
    END LOOP;
    FOR r IN SELECT * FROM resources WHERE ids?id::text LOOP
        r.id:=(ids->>r.id::text)::uuid; r.course_id:=dest; r.activity_id:=(ids->>r.activity_id::text)::uuid;
        r.asset_id:=(ids->>r.asset_id::text)::uuid;
        INSERT INTO resources SELECT r.*;
    END LOOP;
    INSERT INTO decks SELECT (ids->>activity_id::text)::uuid,title FROM decks WHERE ids?activity_id::text;
    INSERT INTO cards(course_id,deck_id,ordinal,front,back,example,audio_id,image_id)
       SELECT dest,(ids->>deck_id::text)::uuid,ordinal,front,back,example,(ids->>audio_id::text)::uuid,(ids->>image_id::text)::uuid
       FROM cards WHERE ids?deck_id::text AND trash_id IS NULL;
    FOR paper IN SELECT * FROM papers WHERE ids?id::text LOOP
        paper.id:=(ids->>paper.id::text)::uuid; paper.activity_id:=(ids->>paper.activity_id::text)::uuid; paper.revision:=1;
        INSERT INTO papers SELECT paper.*;
    END LOOP;
    FOR question IN SELECT * FROM questions WHERE ids?id::text LOOP
        question.id:=(ids->>question.id::text)::uuid; question.paper_id:=(ids->>question.paper_id::text)::uuid;
        INSERT INTO questions SELECT question.*;
    END LOOP;
    INSERT INTO question_resources SELECT (ids->>question_id::text)::uuid,ordinal,(ids->>resource_id::text)::uuid
        FROM question_resources WHERE ids?question_id::text;
    INSERT INTO answer_keys SELECT (ids->>question_id::text)::uuid,expected,explanation FROM answer_keys WHERE ids?question_id::text;
    RETURN dest;
END $$;

COMMIT;
