BEGIN;
SET LOCAL search_path=learning,pg_catalog;

CREATE FUNCTION commit_rows(actor uuid, preview_id uuid, entries jsonb) RETURNS uuid[]
LANGUAGE plpgsql SET search_path=learning,pg_catalog AS $$
DECLARE
    src imports;
    entry jsonb;
    question jsonb;
    task uuid;
    paper uuid;
    question_id_new uuid;
    result uuid[]:='{}';
    content jsonb;
    video_id text;
    row_title text;
BEGIN
    SELECT * INTO src FROM imports WHERE actor_id=actor AND id=preview_id FOR UPDATE;
    IF NOT FOUND THEN RAISE SQLSTATE 'P0404'; END IF;
    PERFORM require_course(actor,src.course_id,'edit');
    IF src.committed_at IS NOT NULL OR src.state<>'ready' THEN RAISE SQLSTATE 'P0409'; END IF;
    IF src.kind='pdf' AND jsonb_array_length(entries)<>1 THEN RAISE SQLSTATE 'P0422'; END IF;
    FOR entry IN SELECT jsonb_array_elements(entries) LOOP
        row_title:=entry->>'title';
        question:=entry->'question';
        IF src.kind='pdf' AND entry->>'url' IS NULL AND entry->>'question' IS NULL THEN
            content:=jsonb_build_object('type','ACT03','resources',jsonb_build_array(
                jsonb_build_object('kind','pdf','title',row_title,'assetId',src.source_asset_id)));
        ELSIF entry->>'url' IS NOT NULL AND src.kind<>'pdf' THEN
            video_id:=substring(entry->>'url' FROM '(?:youtu\.be/|[?&]v=)([a-zA-Z0-9_-]{11})(?:[&#]|$)');
            IF video_id IS NULL THEN RAISE SQLSTATE 'P0422'; END IF;
            content:=jsonb_build_object('type','ACT01','resources',jsonb_build_array(
                jsonb_build_object('kind','youtube','title',row_title,'youtubeId',video_id)));
        ELSIF entry->>'question' IS NOT NULL AND src.kind IN ('csv','xlsx') THEN
            content:=jsonb_build_object('type','ACT07','resources','[]'::jsonb);
        ELSE RAISE SQLSTATE 'P0422'; END IF;
        task:=(edit_content(actor,'CreateActivity',src.lesson_id,content ||
            jsonb_build_object('title',row_title,'required',true,'estimatedSeconds',0),null)#>>'{}')::uuid;
        IF entry->>'question' IS NOT NULL THEN
            INSERT INTO papers(activity_id,revision,title) VALUES(task,1,row_title) RETURNING id INTO paper;
            INSERT INTO questions(paper_id,ordinal,kind,part,group_key,prompt,passages,options,tags,prep_seconds,response_seconds,min_words)
              VALUES(paper,0,question->>'type',(question->>'part')::int,question->>'group',question->>'prompt',
                  CASE WHEN question?'passages' THEN ARRAY(SELECT jsonb_array_elements_text(question->'passages'))
                       ELSE array_remove(ARRAY[question->>'passage'],null) END,
                  coalesce(nullif(question->'options','null'),'[]'),ARRAY(SELECT jsonb_array_elements_text(question->'tags')),
                  (question->>'prepSeconds')::int,(question->>'responseSeconds')::int,(question->>'minWords')::int)
              RETURNING id INTO question_id_new;
            INSERT INTO answer_keys(question_id,expected,explanation)
              VALUES(question_id_new,CASE WHEN question->>'answer' IS NOT NULL THEN
                  ARRAY(SELECT jsonb_array_elements_text(question->'answer')) END,question->>'explanation');
        END IF;
        result:=array_append(result,task);
    END LOOP;
    UPDATE imports SET result_ids=result,committed_at=now() WHERE id=preview_id;
    RETURN result;
END $$;
COMMIT;
