using FourSkill.Application;
using System.Text.Json;
using Npgsql;

namespace FourSkill.Infrastructure;

internal sealed class FileStore(FourSkillDb db) : IFileStore
{
    public async Task<UploadSlot> Reserve(Guid user,Guid? course,string purpose,UploadInput input,string key,CancellationToken ct)
    {
        var body=JsonSerializer.Serialize(input,JsonSerializerOptions.Web);
        var json=await Read("SELECT learning.reserve_file(@actor,@course::uuid,@purpose,@body::jsonb,@key)::text",ct,
            ("actor",user),("course",(object?)course??DBNull.Value),("purpose",purpose),("body",body),("key",key));
        return JsonSerializer.Deserialize<UploadSlot>(json,JsonSerializerOptions.Web)!;
    }

    public async Task<FileRecord> Pending(Guid user,Guid id,CancellationToken ct)
    {
        var connection=await db.OpenAsync(ct);
        await using var cmd=connection.Command("""
            SELECT id,object_key,mime_type,bytes,original_name,asset_id IS NULL AND expires_at<=now(),asset_id IS NOT NULL
            FROM learning.uploads WHERE id=@id AND uploader_id=@actor
            """,("id",id),("actor",user));
        await using var row=await cmd.ExecuteReaderAsync(ct);
        if(!await row.ReadAsync(ct)) throw DatabaseErrors.Missing();
        if(row.GetBoolean(5)) throw new Failure(410,"EXPIRED","Phiên tải lên đã hết hạn.");
        return new(id,row.GetString(1),row.GetString(2),row.GetInt64(3),row.GetString(4),"r2");
    }

    public Task<string> Complete(Guid user,Guid id,CancellationToken ct)=>
        Read("SELECT learning.finalize_file(@actor,@id)::text",ct,("actor",user),("id",id));

    public async Task<FileRecord> Resolve(Guid user,Guid id,bool download,CancellationToken ct)
    {
        var connection=await db.OpenAsync(ct);
        await using var cmd=connection.Command("""
            SELECT id,object_key,mime_type,bytes,display_name,provider FROM learning.accessible_file(@actor,@id,@download)
            """,("actor",user),("id",id),("download",download));
        await using var row=await cmd.ExecuteReaderAsync(ct);
        if(!await row.ReadAsync(ct)) throw Files.Denied();
        return new(id,row.GetString(1),row.GetString(2),row.GetInt64(3),row.GetString(4),row.GetString(5));
    }

    private async Task<string> Read(string sql,CancellationToken ct,params (string Name,object Value)[] args)
    {
        try { return await db.ReadJsonAsync(sql,ct,args) ?? throw DatabaseErrors.Missing(); }
        catch(PostgresException e){throw DatabaseErrors.Translate(e);}
    }
}
