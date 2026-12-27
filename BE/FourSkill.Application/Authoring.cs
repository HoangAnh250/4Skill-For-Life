using System.Text.Json;
using System.Text.RegularExpressions;

namespace FourSkill.Application;

public enum Edit
{
    CreateCourse, DuplicateCourse, EditCourse, SetVisibility, SetFlags, ListGrants, SetGrant, RevokeGrant,
    MoveItem, CreateChapter, EditChapter, CreateLesson, EditLesson, CreateActivity, EditActivity,
    BrowseLibrary, CreateFolder, EditFolder, EditAsset, DeleteCourse, DeleteChapter, DeleteLesson,
    DeleteActivity, DeleteFolder, DeleteAsset, ListTrash, RestoreItem, GetUsage
}
public record Command(Guid User, Edit Operation, Guid Id, JsonElement Data, Guid? Other = null);
public interface IAuthoringStore
{
    Task<string?> ExecuteAsync(Command request, CancellationToken ct);
}

public sealed class Authoring(IAuthoringStore store)
{
    public Task<string?> ExecuteAsync(Command request, CancellationToken ct)
    {
        var data = request.Data;
        switch(request.Operation)
        {
            case Edit.CreateCourse or Edit.EditCourse:
                Title(data);
                Title(data,"category");
                if (data.TryGetProperty("skills",out var skills) && skills.EnumerateArray().Any(s =>
                    s.GetString() is not ("listening" or "reading" or "writing" or "speaking")))
                    throw Failure.Invalid("skills");
                break;
            case Edit.SetVisibility:
                if (Title(data,"visibility") is not ("private" or "shared" or "public")) throw Failure.Invalid("visibility");
                break;
            case Edit.SetGrant:
                Title(data,"recipient");
                var permissions = data.GetProperty("permissions").EnumerateArray().Select(x=>x.GetString()).ToArray();
                if (permissions.Length==0 || permissions.Distinct().Count()!=permissions.Length ||
                    permissions.Any(x=>x is not ("viewer" or "editor" or "contributor" or "duplicate" or "download")) ||
                    !permissions.Any(x=>x is "viewer" or "editor" or "contributor"))
                    throw Failure.Invalid("permissions");
                break;
            case Edit.SetFlags:
                data.GetProperty("favorite").GetBoolean();
                data.GetProperty("archived").GetBoolean();
                break;
            case Edit.CreateChapter or Edit.EditChapter:
                Title(data);
                break;
            case Edit.CreateLesson or Edit.EditLesson:
                Title(data);
                if (Title(data,"status") is not ("published" or "unpublished")) throw Failure.Invalid("status");
                data.GetProperty("allowManual").GetBoolean();
                break;
            case Edit.CreateActivity or Edit.EditActivity:
                ValidateActivity(data);
                break;
            case Edit.MoveItem:
                if (Title(data,"kind") is not ("chapter" or "lesson" or "activity") || data.GetProperty("index").GetInt32()<0)
                    throw Failure.Invalid("index");
                data.GetProperty("parentId").GetGuid();
                data.GetProperty("itemId").GetGuid();
                break;
            case Edit.CreateFolder or Edit.EditFolder: FileName(data,"name"); break;
            case Edit.EditAsset: FileName(data,"displayName"); break;
        }
        return store.ExecuteAsync(request,ct);
    }

    internal static string Title(JsonElement data,string key="title") =>
        data.GetProperty(key).GetString()?.Trim() is {Length: >0 and <=255} title && !title.Any(char.IsControl)
            ? title : throw Failure.Invalid(key);

    internal static string FileName(JsonElement data, string key)
    {
        var name=Title(data,key);
        if (name is "." or ".." || name.IndexOfAny(['/', '\\', ':'])>=0) throw Failure.Invalid(key);
        return name;
    }

    private static void ValidateActivity(JsonElement data)
    {
        Title(data);
        var kind=Title(data,"type");
        if (!Regex.IsMatch(kind,@"^ACT(0[1-9]|1[0-7])$") || data.GetProperty("estimatedSeconds").GetInt32()<0)
            throw Failure.Invalid("type");
        data.GetProperty("required").GetBoolean();
        var resources=data.GetProperty("resources");
        foreach(var item in resources.EnumerateArray())
        {
            Title(item);
            var source=Title(item,"kind");
            if (new[]{"assetId","url","youtubeId"}.Count(key=>item.TryGetProperty(key,out var x) && x.ValueKind!=JsonValueKind.Null)!=1)
                throw Failure.Invalid("resources");
            switch(source)
            {
                case "external" or "driveVideo":
                    if (!Uri.TryCreate(item.GetProperty("url").GetString(),UriKind.Absolute,out var uri)
                        || uri.Scheme!="https" || uri.UserInfo.Length>0 ||
                        (source=="driveVideo" && uri.Host!="drive.google.com")) throw Failure.Invalid("url");
                    break;
                case "youtube":
                    if(!Regex.IsMatch(Title(item,"youtubeId"),@"^[a-zA-Z0-9_-]{11}$")) throw Failure.Invalid("youtubeId");
                    break;
                case "audio" or "pdf" or "image": item.GetProperty("assetId").GetGuid(); break;
                default: throw Failure.Invalid("kind");
            }
        }
        if(data.TryGetProperty("cues",out var cues))
            foreach(var cue in cues.EnumerateArray())
            {
                var start=cue.GetProperty("startMs").GetInt32();
                if(start<0 || cue.TryGetProperty("endMs",out var end) && end.GetInt32()<=start ||
                    string.IsNullOrWhiteSpace(cue.GetProperty("text").GetString())) throw Failure.Invalid("cues");
            }
    }
}
