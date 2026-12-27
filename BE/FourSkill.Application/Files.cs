namespace FourSkill.Application;

public record UploadInput(string DisplayName, Guid? FolderId, string OriginalName, string RelativePath, string MimeType, long Bytes);
public record AssetAccess(string Action);
public record FileRecord(Guid Id, string Key, string Mime, long Bytes, string Name, string Provider);
public record UploadSlot(Guid Id, DateTimeOffset ExpiresAt, string ContentType);
public record Ticket(Guid User, Guid Id, string Action);
public interface IFileStore
{
    Task<UploadSlot> Reserve(Guid user, Guid? course, string purpose, UploadInput input, string key, CancellationToken ct);
    Task<FileRecord> Pending(Guid user,Guid id,CancellationToken ct);
    Task<string> Complete(Guid user, Guid id, CancellationToken ct);
    Task<FileRecord> Resolve(Guid user, Guid id, bool download, CancellationToken ct);
}
public interface IObjects
{
    string Prefix { get; }
    Task Write(FileRecord file,Stream content,CancellationToken ct);
    Task<Stream> Open(FileRecord file,CancellationToken ct);
    Task<bool> Exists(FileRecord file,CancellationToken ct);
}

public sealed class Files(IFileStore store,IObjects storage)
{
    private static readonly Dictionary<string,string[]> Types = new()
    {
        ["application/pdf"]=[".pdf"],["audio/mpeg"]=[".mp3"],["audio/wav"]=[".wav"],
        ["audio/mp4"]=[".m4a"],["audio/webm"]=[".webm"],["audio/ogg"]=[".ogg"],
        ["image/png"]=[".png"],["image/jpeg"]=[".jpeg",".jpg"],["image/webp"]=[".webp"],
        ["text/csv"]=[".csv"],["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"]=[".xlsx"],
        ["application/zip"]=[".zip"],["video/mp4"]=[".mp4"],["video/webm"]=[".webm"]
    };

    public Task<UploadSlot> Prepare(Guid user,Guid? course,string purpose,UploadInput input,CancellationToken ct)
    {
        if(course==null && (purpose is not ("avatar" or "recording" or "submission") || input.FolderId!=null))
            throw Failure.Invalid("purpose");
        if(input.Bytes is <1 or >1000000000) throw Failure.Invalid("bytes");
        var path=input.RelativePath?.Split('/');
        if(path==null || input.RelativePath!.Length>255 || path.Length>32 || path[^1]!=input.OriginalName ||
            path.Append(input.DisplayName).Any(x=>string.IsNullOrWhiteSpace(x)||x.Length>255||x is "." or ".." ||
            x.IndexOfAny([':', '\\','/'])>=0 || x.Any(char.IsControl))) throw Failure.Invalid("relativePath");
        var mime=input.MimeType?.Split(';')[0].Trim().ToLowerInvariant();
        if(mime==null || !Types.TryGetValue(mime,out var extensions) ||
            !extensions.Contains(Path.GetExtension(input.OriginalName).ToLowerInvariant()) ||
            purpose=="avatar" && !mime.StartsWith("image/") || purpose=="recording" && !mime.StartsWith("audio/"))
            throw Failure.Invalid("mimeType");
        return store.Reserve(user,course,purpose,input with { MimeType=mime },storage.Prefix+Guid.NewGuid().ToString("N"),ct);
    }

    public async Task Put(Ticket ticket,Stream body,long? length,string? mime,CancellationToken ct)
    {
        if(ticket.Action!="put") throw Denied();
        var file=await store.Pending(ticket.User,ticket.Id,ct);
        if(length!=file.Bytes || !string.Equals(mime,file.Mime,StringComparison.OrdinalIgnoreCase))
            throw Failure.Invalid("contentType");
        await storage.Write(file,body,ct);
    }

    public async Task<string> Finish(Guid user,Guid id,CancellationToken ct)
    {
        var file=await store.Pending(user,id,ct);
        if(!await storage.Exists(file,ct)) throw new Failure(409,"UPLOAD_INCOMPLETE","Chưa nhận đủ tệp.");
        return await store.Complete(user,id,ct);
    }

    public Task<FileRecord> Access(Guid user, Guid id,string action,CancellationToken ct)
    {
        if(action is not ("view" or "download")) throw Failure.Invalid("action");
        return store.Resolve(user,id,action=="download",ct);
    }

    public async Task<(Stream Data,FileRecord File)> Read(Ticket ticket,CancellationToken ct)
    {
        var file=await Access(ticket.User,ticket.Id,ticket.Action,ct);
        if(file.Provider=="drive") throw Denied();
        return (await storage.Open(file,ct),file);
    }

    public static Failure Denied()=>new(403,"ACCESS_DENIED","Không đủ quyền truy cập tài liệu.");
}
