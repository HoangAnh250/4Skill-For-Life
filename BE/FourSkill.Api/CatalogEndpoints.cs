using Microsoft.AspNetCore.Mvc;

namespace FourSkill.Api;

internal sealed class CourseFilter
{
    [FromQuery(Name = "tab")] public string? Tab { get; init; }
    [FromQuery(Name = "q")] public string? Query { get; init; }
    [FromQuery] public string? Skill { get; init; }
    [FromQuery] public string? Certificate { get; init; }
    [FromQuery] public string? Category { get; init; }
    [FromQuery] public string? Level { get; init; }
    [FromQuery] public string? Tag { get; init; }
    [FromQuery] public int? TargetScore { get; init; }
}

internal static class CatalogEndpoints
{
    public static void Map(RouteGroupBuilder api)
    {
        api.MapGet("/courses", async (HttpContext ctx, FourSkillDb db,
            [AsParameters] CourseFilter filter, CancellationToken ct) =>
        {
            var tab = filter.Tab ?? "all";
            if (tab is not ("all" or "owned" or "learning" or "completed" or "shared" or "public" or "favorite" or "archived"))
                throw ApiProblem.Invalid("tab");
            if (filter.Skill is not null and not ("listening" or "reading" or "speaking" or "writing"))
                throw ApiProblem.Invalid("skill");
            if (filter.TargetScore < 0) throw ApiProblem.Invalid("targetScore");
            return ApiProblem.Json(await db.ReadJsonAsync(CatalogSql.Courses, ct,
                ("user", ApiProblem.User(ctx)), ("tab", tab), ("q", Query(filter.Query)),
                ("skill", Query(filter.Skill)), ("certificate", Query(filter.Certificate)),
                ("category", Query(filter.Category)), ("level", Query(filter.Level)),
                ("tag", Query(filter.Tag)), ("target", filter.TargetScore ?? -1)));
        }).WithName("listCourses");

        api.MapGet("/courses/{courseId:guid}", async (HttpContext ctx, FourSkillDb db, Guid courseId, CancellationToken ct) =>
            ApiProblem.Json(await db.ReadJsonAsync(CatalogSql.Outline, ct,
                ("user", ApiProblem.User(ctx)), ("course", courseId)))).WithName("getOutline");

        api.MapGet("/lessons/{id:guid}", async (HttpContext ctx, FourSkillDb db, Guid id, CancellationToken ct) =>
            ApiProblem.Json(await db.ReadJsonAsync(CatalogSql.Lesson, ct,
                ("user", ApiProblem.User(ctx)), ("lesson", id)))).WithName("getLesson");

        api.MapGet("/me/practice-activities", async (HttpContext ctx, FourSkillDb db, string? source,
            Guid? courseId, string? q, CancellationToken ct) =>
        {
            if (source is not null and not ("examBank" or "course")) throw ApiProblem.Invalid("source");
            return ApiProblem.Json(await db.ReadJsonAsync(CatalogSql.Practice, ct,
                ("user", ApiProblem.User(ctx)), ("source", source ?? ""),
                ("course", courseId ?? Guid.Empty), ("q", Query(q))));
        }).WithName("listPracticeActivities");

        api.MapGet("/me/decks", async (HttpContext ctx, FourSkillDb db, Guid? courseId, string? q, CancellationToken ct) =>
            ApiProblem.Json(await db.ReadJsonAsync(CatalogSql.Decks, ct,
                ("user", ApiProblem.User(ctx)), ("course", courseId ?? Guid.Empty), ("q", Query(q))))).WithName("listDecks");

        api.MapGet("/cards", async (HttpContext ctx, FourSkillDb db, string? activityIds, CancellationToken ct) =>
        {
            var parts = activityIds?.Split(',') ?? [];
            if (parts.Length is < 1 or > 50 || parts.Any(p => !Guid.TryParse(p, out _)))
                throw ApiProblem.Invalid("activityIds");
            var ids = parts.Select(Guid.Parse).Distinct().ToArray();
            var json = await db.ReadJsonAsync(CatalogSql.CardBatch, ct,
                ("user", ApiProblem.User(ctx)), ("activities", ids));
            return json is null
                ? throw new ApiProblem(403, "ACCESS_DENIED", "Bạn không có quyền xem một bộ thẻ trong danh sách.")
                : ApiProblem.Json(json);
        }).WithName("listCardsBatch");
    }

    private static string Query(string? value) => value?.Trim() switch
    {
        { Length: > 255 } => throw ApiProblem.Invalid("query"),
        null => "",
        var valid => valid
    };
}

internal static class CatalogSql
{
    // Reused across the read endpoints. User identity comes from the authenticated session.
    private const string Visible = """
        WITH access AS (
            SELECT * FROM learning.course_access WHERE user_id=@user
        ), visible_chapters AS (
            SELECT ch.*, ac.can_edit FROM learning.chapters ch JOIN access ac ON ac.course_id=ch.course_id
            WHERE ch.trash_id IS NULL AND ch.purged_at IS NULL
        ), visible_lessons AS (
            SELECT l.*, ch.can_edit FROM learning.lessons l JOIN visible_chapters ch ON ch.id=l.chapter_id
            WHERE l.trash_id IS NULL AND l.purged_at IS NULL AND (l.status='published' OR ch.can_edit)
        ), visible_activities AS (
            SELECT a.* FROM learning.activities a JOIN visible_lessons l ON l.id=a.lesson_id
            WHERE a.trash_id IS NULL AND a.purged_at IS NULL
        ), course_runs AS (
            SELECT DISTINCT ON (course_id) course_id,id
            FROM learning.runs WHERE user_id=@user AND closed_at IS NULL
                AND num_nonnulls(chapter_id,lesson_id,activity_id)=0
            ORDER BY course_id,started_at DESC,id DESC
        ), lesson_runs AS (
            SELECT l.id AS lesson_id, r.id AS run_id
            FROM visible_lessons l
            LEFT JOIN LATERAL (
                SELECT r.id FROM learning.runs r
                WHERE r.user_id=@user AND r.course_id=l.course_id AND r.closed_at IS NULL
                  AND r.activity_id IS NULL
                  AND (r.chapter_id IS NULL OR r.chapter_id=l.chapter_id)
                  AND (r.lesson_id IS NULL OR r.lesson_id=l.id)
                ORDER BY r.started_at DESC,r.id DESC LIMIT 1
            ) r ON true
        ), activity_runs AS (
            SELECT a.id AS activity_id, r.id AS run_id
            FROM visible_activities a JOIN visible_lessons l ON l.id=a.lesson_id
            LEFT JOIN LATERAL (
                SELECT r.id FROM learning.runs r
                WHERE r.user_id=@user AND r.course_id=l.course_id AND r.closed_at IS NULL
                  AND (r.activity_id IS NULL OR r.activity_id=a.id)
                  AND (r.chapter_id IS NULL OR r.chapter_id=l.chapter_id)
                  AND (r.lesson_id IS NULL OR r.lesson_id=l.id)
                ORDER BY r.started_at DESC,r.id DESC LIMIT 1
            ) r ON true
        ), current_activity AS (
            SELECT ar.activity_id,ar.run_id,ra.completed_at,ra.elapsed_seconds,ra.position_ms,ra.page
            FROM activity_runs ar LEFT JOIN learning.run_activities ra
            ON ra.run_id=ar.run_id AND ra.activity_id=ar.activity_id
        ), current_lesson AS (
            SELECT lr.lesson_id,lr.run_id,lp.completed_at,history.first_completed_at
            FROM lesson_runs lr LEFT JOIN learning.lesson_progress lp
                ON lp.run_id=lr.run_id AND lp.lesson_id=lr.lesson_id
            LEFT JOIN LATERAL (
                SELECT min(p.first_completed_at) first_completed_at FROM learning.lesson_progress p
                WHERE p.lesson_id=lr.lesson_id AND p.user_id=@user
            ) history ON true
        )
        """;

    private const string CourseProjection = """
        , course_rows AS (
            SELECT c.*, ac.is_owner,cm.last_opened_at,
                coalesce(cm.favorite,false) AS favorite,coalesce(cm.archived,false) AS archived,
                stats.total,stats.done,
                jsonb_strip_nulls(jsonb_build_object(
                    'summary',c.details->'summary','description',c.details->'description',
                    'entryScore',c.details->'entryScore','estimatedDays',c.details->'estimatedDays',
                    'instructor',c.details->'instructor','level',c.level,'targetScore',c.target_score
                )) || jsonb_build_object(
                    'id',c.id,'title',c.title,'category',c.category,'template',c.template,
                    'coverId',c.cover_id,'visibility',c.visibility,'skills',c.skills,
                    'certificates',c.certificates,'categories',c.categories,'tags',c.tags,
                    'owner',jsonb_build_object('id',u.id,'username',u.username,'fullName',u.full_name),
                    'permissions',array_remove(ARRAY['viewer',CASE WHEN ac.can_edit THEN 'editor' END,
                        CASE WHEN ac.can_contribute THEN 'contributor' END,CASE WHEN ac.can_download THEN 'download' END,
                        CASE WHEN ac.can_duplicate THEN 'duplicate' END],null),
                    'progress',jsonb_build_object('done',stats.done,'total',stats.total,
                        'percent',round(100.0*stats.done/nullif(stats.total,0),2),'firstCompletedAt',cm.first_completed_at),
                    'videoSeconds',media.seconds,'favorite',coalesce(cm.favorite,false),'archived',coalesce(cm.archived,false)
                ) AS dto
            FROM access ac JOIN learning.courses c ON c.id=ac.course_id
            JOIN learning.users u ON u.id=c.owner_id
            LEFT JOIN learning.course_members cm ON cm.course_id=c.id AND cm.user_id=@user
            CROSS JOIN LATERAL (
                SELECT count(*) total,count(cl.completed_at) done
                FROM visible_lessons l JOIN current_lesson cl ON cl.lesson_id=l.id
                WHERE l.course_id=c.id AND l.status='published'
            ) stats
            CROSS JOIN LATERAL (
                SELECT sum(r.duration_seconds) seconds FROM visible_activities a
                JOIN visible_lessons l ON l.id=a.lesson_id
                JOIN learning.resources r ON r.activity_id=a.id
                WHERE a.course_id=c.id AND l.status='published' AND NOT r.question_only
                    AND r.kind IN ('youtube','driveVideo')
            ) media
        )
        """;

    public const string Courses = Visible + CourseProjection + """
        SELECT coalesce(jsonb_agg(dto ORDER BY lower(title),id),'[]')::text
        FROM course_rows
        WHERE CASE @tab
            WHEN 'owned' THEN is_owner AND NOT archived
            WHEN 'learning' THEN last_opened_at IS NOT NULL AND (done<total OR total=0) AND NOT archived
            WHEN 'completed' THEN total>0 AND done=total AND NOT archived
            WHEN 'shared' THEN visibility='shared' AND NOT is_owner AND NOT archived
            WHEN 'public' THEN visibility='public' AND NOT archived
            WHEN 'favorite' THEN favorite AND NOT archived
            WHEN 'archived' THEN archived
            ELSE NOT archived END
        AND (@q='' OR strpos(lower(title || ' ' || coalesce(details->>'summary','')),lower(@q))>0)
        AND (@skill='' OR @skill=ANY(skills))
        AND (@certificate='' OR EXISTS(SELECT 1 FROM unnest(certificates) s WHERE lower(s)=lower(@certificate)))
        AND (@category='' OR lower(category)=lower(@category)
            OR EXISTS(SELECT 1 FROM unnest(categories) s WHERE lower(s)=lower(@category)))
        AND (@level='' OR lower(level)=lower(@level))
        AND (@tag='' OR EXISTS(SELECT 1 FROM unnest(tags) s WHERE lower(s)=lower(@tag)))
        AND (@target<0 OR target_score=@target)
        """;

    private const string LessonProjection = """
        , lesson_rows AS (
            SELECT l.*, cl.run_id,
                jsonb_strip_nulls(jsonb_build_object('day',l.day_number,'primaryExamActivity',exam.dto))
                || jsonb_build_object(
                   'id',l.id,'courseId',l.course_id,'title',l.title,'status',l.status,'allowManual',l.allow_manual,
                   'runId',cl.run_id,'activityTypes',stats.activity_types,'deckIds',stats.deck_ids,
                   'cardCount',counts.card_count,
                   'progress',jsonb_build_object('done',stats.done,'total',stats.total,
                     'percent',round(100.0*stats.done/nullif(stats.total,0),2),'firstCompletedAt',cl.first_completed_at)
                ) dto
            FROM visible_lessons l JOIN current_lesson cl ON cl.lesson_id=l.id
            CROSS JOIN LATERAL (
                SELECT count(*) total, count(ca.completed_at) done,
                       coalesce(jsonb_agg(DISTINCT a.kind),'[]') activity_types,
                       coalesce(jsonb_agg(a.id ORDER BY a.ordinal) FILTER(WHERE a.kind='ACT08'),'[]') deck_ids
                FROM visible_activities a JOIN current_activity ca ON ca.activity_id=a.id WHERE a.lesson_id=l.id
            ) stats
            CROSS JOIN LATERAL (
                SELECT count(*) card_count FROM visible_activities a JOIN learning.cards c ON c.deck_id=a.id
                WHERE a.lesson_id=l.id AND a.kind='ACT08' AND c.trash_id IS NULL
            ) counts
            LEFT JOIN LATERAL (
                SELECT jsonb_build_object('id',a.id,'title',a.title,'type',a.kind) dto
                FROM visible_activities a WHERE a.lesson_id=l.id AND a.kind IN ('ACT07','ACT14')
                ORDER BY a.ordinal LIMIT 1
            ) exam ON true
        )
        """;

    public const string Outline = Visible + CourseProjection + LessonProjection + """
        SELECT jsonb_build_object('course', c.dto,'runId',cr.id,'chapters',coalesce((
            SELECT jsonb_agg(jsonb_build_object('id',ch.id,'title',ch.title,'lessons',coalesce((
                SELECT jsonb_agg(l.dto ORDER BY l.ordinal) FROM lesson_rows l WHERE l.chapter_id=ch.id
            ),'[]')) ORDER BY ch.ordinal)
            FROM visible_chapters ch WHERE ch.course_id=c.id AND
                (ch.can_edit OR EXISTS(SELECT 1 FROM visible_lessons l WHERE l.chapter_id=ch.id))
        ), '[]'))::text
        FROM course_rows c LEFT JOIN course_runs cr ON cr.course_id=c.id WHERE c.id=@course
        """;

    public const string Lesson = Visible + LessonProjection + """
        SELECT (l.dto || jsonb_build_object('chapterId',l.chapter_id,'activities',coalesce((
            SELECT jsonb_agg(
                jsonb_strip_nulls(jsonb_build_object('text',a.body,'minScorePercent',a.min_score,
                    'minWatchPercent',a.min_watch,'positionMs',ca.position_ms,'page',ca.page))
                || jsonb_build_object('id',a.id,'title',a.title,'type',a.kind,'required',a.required,
                    'estimatedSeconds',a.estimated_seconds,'cues',a.cues,'completed',ca.completed_at IS NOT NULL,
                    'actualSeconds',coalesce(ca.elapsed_seconds,0),'resources',media.resources,
                    'lastResourceId',media.last_id,'resourceProgress',media.progress,
                    'lastDeckScorePercent',deck.score) ORDER BY a.ordinal)
            FROM visible_activities a JOIN current_activity ca ON ca.activity_id=a.id
            LEFT JOIN LATERAL (
                SELECT round(100.0*e.correct_count/nullif(e.deck_size,0),2) score
                FROM learning.study_events e WHERE e.activity_id=a.id AND e.run_id=ca.run_id AND e.deck_mode IS NOT NULL
                ORDER BY e.received_at DESC,e.event_id DESC LIMIT 1
            ) deck ON true
            CROSS JOIN LATERAL (
                SELECT coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
                    'resourceId',r.id,'title',r.title,'kind',r.kind,'assetId',r.asset_id,
                    'youtubeId',r.youtube_id,'url',r.external_url,'durationSeconds',r.duration_seconds
                )) ORDER BY r.ordinal),'[]') resources,
                (array_agg(r.id ORDER BY rp.updated_at DESC,r.id) FILTER(WHERE rp.resource_id IS NOT NULL))[1] last_id,
                coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('resourceId',r.id,
                    'positionMs',rp.position_ms,'page',rp.page,'updatedAt',rp.updated_at)) ORDER BY r.ordinal)
                    FILTER(WHERE rp.resource_id IS NOT NULL),'[]') progress
                FROM learning.resources r
                LEFT JOIN learning.assets f ON f.id=r.asset_id
                LEFT JOIN learning.resource_progress rp ON rp.resource_id=r.id AND rp.run_id=ca.run_id
                WHERE r.activity_id=a.id AND NOT r.question_only AND (r.asset_id IS NULL OR (
                    f.trash_id IS NULL AND NOT EXISTS (
                        WITH RECURSIVE ancestors AS (
                            SELECT id,parent_id,trash_id FROM learning.folders WHERE id=f.folder_id
                            UNION
                            SELECT folder.id,folder.parent_id,folder.trash_id
                            FROM learning.folders folder JOIN ancestors p ON p.parent_id=folder.id
                        ) SELECT 1 FROM ancestors WHERE trash_id IS NOT NULL
                    )
                ))
            ) media
            WHERE a.lesson_id=l.id
        ),'[]')))::text
        FROM lesson_rows l WHERE l.id=@lesson
        """;

    private const string Catalog = Visible + """
        , catalog AS (
            SELECT p.*, ar.run_id FROM learning.published_catalog p
            JOIN activity_runs ar ON ar.activity_id=p.activity_id
        )
        """;

    public const string Practice = Catalog + """
        SELECT coalesce(jsonb_agg(jsonb_build_object('courseId',p.course_id,'courseTitle',p.course_title,
            'courseTemplate',p.template,'chapterTitle',p.chapter_title,'lessonId',p.lesson_id,
            'lessonTitle',p.lesson_title,'activityId',p.activity_id,'activityTitle',p.activity_title,
            'runId',p.run_id,'type',p.kind,'estimatedSeconds',p.estimated_seconds)
            ORDER BY lower(p.course_title),p.course_id,p.chapter_order,p.lesson_order,p.activity_order),'[]')::text
        FROM catalog p WHERE p.kind IN ('ACT07','ACT14')
            AND (@source='' OR (p.template='examPreparation')=(@source='examBank'))
            AND (@course='00000000-0000-0000-0000-000000000000' OR p.course_id=@course)
            AND (@q='' OR strpos(lower(concat_ws(' ',p.course_title,p.lesson_title,p.activity_title)),lower(@q))>0)
        """;

    public const string Decks = Catalog + """
        SELECT coalesce(jsonb_agg(jsonb_build_object('courseId',p.course_id,'lessonId',p.lesson_id,
            'activityId',p.activity_id,'runId',p.run_id,'courseTitle',p.course_title,'chapterTitle',p.chapter_title,
            'title',d.title,'cardCount',counts.total,'dueCount',counts.due,'newCount',counts.fresh)
            ORDER BY lower(p.course_title),p.course_id,p.chapter_order,p.lesson_order,p.activity_order),'[]')::text
        FROM catalog p JOIN learning.decks d ON d.activity_id=p.activity_id
        CROSS JOIN LATERAL (
            SELECT count(*) total,count(*) FILTER(WHERE r.due_at<=now() AND rated.exists) due,
                   count(*) FILTER(WHERE NOT rated.exists) fresh
            FROM learning.cards c
            LEFT JOIN learning.reviews r ON r.card_id=c.id AND r.user_id=@user
            CROSS JOIN LATERAL (SELECT EXISTS(SELECT 1 FROM learning.ratings WHERE review_id=r.id)) rated(exists)
            WHERE c.deck_id=d.activity_id AND c.trash_id IS NULL
        ) counts
        WHERE p.kind='ACT08' AND (@course='00000000-0000-0000-0000-000000000000' OR p.course_id=@course)
            AND (@q='' OR strpos(lower(concat_ws(' ',p.course_title,p.chapter_title,d.title)),lower(@q))>0)
        """;

    public const string CardBatch = Catalog + """
        SELECT CASE WHEN count(*)=cardinality(@activities) THEN
            coalesce(jsonb_agg(jsonb_build_object('courseId',p.course_id,'lessonId',p.lesson_id,
                'activityId',p.activity_id,'runId',p.run_id,'cards',cards.dto) ORDER BY ids.ordinal),'[]')::text
        END
        FROM unnest(@activities) WITH ORDINALITY ids(id,ordinal)
        JOIN catalog p ON p.activity_id=ids.id AND p.kind='ACT08'
        JOIN learning.decks d ON d.activity_id=p.activity_id
        CROSS JOIN LATERAL (
            SELECT coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
                'id',c.id,'front',c.front,'back',c.back,'example',c.example,'audioId',au.id,
                'imageId',im.id,'dueAt',r.due_at)) ORDER BY c.ordinal NULLS LAST,c.id),'[]') dto
            FROM learning.cards c
            LEFT JOIN learning.assets au ON au.id=c.audio_id AND au.course_id=p.course_id AND au.trash_id IS NULL
            LEFT JOIN learning.assets im ON im.id=c.image_id AND im.course_id=p.course_id AND im.trash_id IS NULL
            LEFT JOIN learning.reviews r ON r.card_id=c.id AND r.user_id=@user
            WHERE c.deck_id=d.activity_id AND c.trash_id IS NULL
        ) cards
        """;
}
