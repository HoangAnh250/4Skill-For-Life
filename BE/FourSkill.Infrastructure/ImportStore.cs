using System.Text.Json;
using FourSkill.Application;
using Npgsql;

namespace FourSkill.Infrastructure;

internal sealed class ImportStore(FourSkillDb db) : IImportStore
{
    public async Task CheckSource(Guid actor,Guid course,Guid asset,CancellationToken ct)
    {
        if(await db.ReadJsonAsync("""
            SELECT 'yes'::text FROM learning.library_files f JOIN learning.course_access ca ON ca.course_id=f.course_id
            WHERE f.id=@asset AND ca.course_id=@course AND ca.user_id=@actor AND ca.can_edit
            """,ct,("actor",actor),("course",course),("asset",asset))==null) throw Files.Denied();
    }

    private const string PreviewJson="""
        SELECT jsonb_build_object('id',id,'state',state,'rows',preview_rows)
            || jsonb_strip_nulls(jsonb_build_object('error',error_message))
        FROM learning.imports WHERE id=@id AND actor_id=@actor
        """;
    public async Task<string> Preview(Guid actor,Guid course,ImportInput input,ImportRow[] rows,CancellationToken ct)
    {
        var connection=await db.OpenAsync(ct);
        await using var tx=await connection.BeginTransactionAsync(ct);
        try
        {
            await using var guard=connection.Command("SELECT learning.require_course(@actor,@course,'edit')",("actor",actor),("course",course));
            await guard.ExecuteNonQueryAsync(ct);
            await using var cmd=connection.Command("""
                INSERT INTO learning.imports(actor_id,course_id,lesson_id,kind,source_asset_id,links,state,preview_rows)
                SELECT @actor,@course,l.id,@kind,@file::uuid,@links,'ready',@rows::jsonb
                FROM learning.lessons l JOIN learning.chapters ch ON ch.id=l.chapter_id
                WHERE l.id=@lesson AND l.course_id=@course AND l.trash_id IS NULL AND ch.trash_id IS NULL
                    AND l.purged_at IS NULL AND ch.purged_at IS NULL
                    AND (@file::uuid IS NULL OR EXISTS(SELECT FROM learning.library_files WHERE course_id=@course AND id=@file::uuid))
                RETURNING jsonb_build_object('id',id,'state',state,'rows',preview_rows)::text
                """,("actor",actor),("course",course),("kind",input.Kind),("file",(object?)input.AssetId??DBNull.Value),
                ("links",input.Links??Array.Empty<string>()),("lesson",input.LessonId),
                ("rows",JsonSerializer.Serialize(rows,JsonSerializerOptions.Web)));
            var result=await cmd.ExecuteScalarAsync(ct) as string ?? throw DatabaseErrors.Missing();
            await tx.CommitAsync(ct);
            return result;
        }
        catch(PostgresException ex){throw DatabaseErrors.Translate(ex);}
    }

    public async Task<string> Get(Guid actor,Guid id,CancellationToken ct)
    {
        var query="SELECT ("+PreviewJson+" AND course_id IN (SELECT course_id FROM learning.course_access WHERE user_id=@actor AND can_edit))::text";
        return await db.ReadJsonAsync(query,ct,("id",id),("actor",actor))??throw DatabaseErrors.Missing();
    }

    public async Task<string> Commit(Guid actor,Guid id,ImportRow[] rows,CancellationToken ct)
    {
        var connection=await db.OpenAsync(ct);
        await using var tx=await connection.BeginTransactionAsync(ct);
        try
        {
            await using var command=connection.Command("""
                SELECT learning.commit_rows(@actor,@id,@rows::jsonb)
                """,("actor",actor),("id",id),("rows",JsonSerializer.Serialize(rows,JsonSerializerOptions.Web)));
            var ids=(Guid[])(await command.ExecuteScalarAsync(ct))!;
            var sql="SELECT coalesce(jsonb_agg(entry ORDER BY array_position(@ids,(entry->>'id')::uuid)),'[]')::text FROM ("+
                CatalogSql.Lesson+") x(payload) CROSS JOIN LATERAL jsonb_array_elements(payload::jsonb->'activities') entry WHERE (entry->>'id')::uuid=ANY(@ids)";
            await using var read=connection.Command(sql.Replace("@lesson","(SELECT lesson_id FROM learning.imports WHERE id=@preview)"),
                ("user",actor),("ids",ids),("preview",id));
            var result=(string)(await read.ExecuteScalarAsync(ct))!;
            await tx.CommitAsync(ct);
            return result;
        }
        catch(PostgresException ex){throw DatabaseErrors.Translate(ex);}
    }
}
