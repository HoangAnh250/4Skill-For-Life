using FourSkill.Application;
using Npgsql;

namespace FourSkill.Infrastructure;

internal sealed class AuthoringStore(FourSkillDb db) : IAuthoringStore
{
    public async Task<string?> ExecuteAsync(FourSkill.Application.Command request, CancellationToken ct)
    {
        var connection = await db.OpenAsync(ct);
        await using var transaction = await connection.BeginTransactionAsync(ct);
        try
        {
            await using var command=connection.Command(
                request.Operation==Edit.DuplicateCourse ? "SELECT to_jsonb(learning.copy_course(@actor,@target))::text" :
                "SELECT learning.edit_content(@actor,@op,@target,@body::jsonb,@other)::text",
                ("actor",request.User),("op",request.Operation.ToString()),("target",request.Id),
                ("body",request.Data.GetRawText()),("other",request.Other??Guid.Empty));
            var json=await command.ExecuteScalarAsync(ct) as string;
            if(json!=null && Guid.TryParse(json.Trim('"'),out var id))
                json=await ProjectAsync(connection, request.User, request.Operation, id, ct);
            await transaction.CommitAsync(ct);
            return json;
        }
        catch(PostgresException e)
        {
            throw DatabaseErrors.Translate(e);
        }
    }

    private static async Task<string> ProjectAsync(NpgsqlConnection conn,Guid user, Edit edit,Guid id,CancellationToken ct)
    {
        var (sql,key)=edit switch
        {
            Edit.CreateLesson or Edit.EditLesson => (CatalogSql.Lesson,"lesson"),
            Edit.CreateActivity or Edit.EditActivity => (CatalogSql.ActivityDto,"activity"),
            Edit.CreateChapter or Edit.EditChapter => (CatalogSql.ChapterDto,"chapter"),
            _ => (CatalogSql.CourseDto,"course")
        };
        await using var cmd=conn.Command(sql,("user",user),(key,id));
        if (key=="activity")
        {
            await using var lookup=conn.Command("SELECT lesson_id FROM learning.activities WHERE id=@id", ("id",id));
            cmd.Parameters.AddWithValue("lesson",(Guid)(await lookup.ExecuteScalarAsync(ct))!);
        }
        return await cmd.ExecuteScalarAsync(ct) as string ?? throw DatabaseErrors.Missing();
    }
}

internal static class DatabaseErrors
{
    public static Failure Missing()=> new(404,"NOT_FOUND","Không tìm thấy nội dung.");
    public static Exception Translate(PostgresException e)=>e.SqlState switch
    {
        "P0403"=>new Failure(403,"ACCESS_DENIED","Bạn không có quyền thực hiện thao tác này."),
        "P0404"=>Missing(),
        "P0410"=>new Failure(410,"EXPIRED","Đã quá thời hạn khôi phục hoặc tải lên."),
        "P0409" or "23505" or "23503" or "40001" or "40P01"=>new Failure(409,"CONFLICT","Dữ liệu đã thay đổi hoặc đang được sử dụng."),
        "P0429"=>new Failure(409,"QUOTA_EXCEEDED","Không đủ dung lượng lưu trữ."),
        "P0422" or "23514" or "23502" or "22023" or "22P02" or "22003" or "22001"=>Failure.Invalid("body"),
        _=>e
    };
}
