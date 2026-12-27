using System.Text.Json;
using System.Text.RegularExpressions;

namespace FourSkill.Application;

public record ImportInput(string Kind, Guid LessonId, Guid? AssetId, string[]? Links);
public record ImportRow(string Title, string? Url=null, JsonElement? Question=null, string? Error=null);
public record ImportCommit(ImportRow[] Rows);
public interface IImportStore
{
    Task CheckSource(Guid actor,Guid course,Guid asset,CancellationToken ct);
    Task<string> Preview(Guid actor, Guid course, ImportInput input, ImportRow[] rows, CancellationToken ct);
    Task<string> Get(Guid actor, Guid id,CancellationToken ct);
    Task<string> Commit(Guid actor,Guid id,ImportRow[] rows,CancellationToken ct);
}
public interface IImportReader
{
    Task<ImportRow[]> Read(FileRecord source,string kind,CancellationToken ct);
    Task<ImportRow[]> Playlist(string playlistId,CancellationToken ct);
}
public sealed class Imports(IImportStore store,IImportReader reader,IFileStore files)
{
    private static string YoutubeKey(string value,bool playlist)
    {
        if(!Uri.TryCreate(value,UriKind.Absolute,out var uri) || uri.Scheme!="https" ||
            uri.Host is not ("youtube.com" or "www.youtube.com" or "m.youtube.com" or "youtu.be"))
            throw Failure.Invalid("links");
        var key=playlist?"list=":"v=";
        var id=uri.Host=="youtu.be" && !playlist ? uri.AbsolutePath.Trim('/') :
            uri.Query.TrimStart('?').Split('&').FirstOrDefault(p=>p.StartsWith(key,StringComparison.Ordinal))?[key.Length..];
        if(!Regex.IsMatch(id??"",playlist?"^[a-zA-Z0-9_-]{10,100}$":"^[a-zA-Z0-9_-]{11}$"))
            throw Failure.Invalid("links");
        return id!;
    }

    public async Task<string> Preview(Guid actor,Guid course,ImportInput input,CancellationToken ct)
    {
        ImportRow[] rows;
        if(input.Kind is "youtubeList" or "playlist")
        {
            if (input.Links is not {Length:>0 and <=500} || input.AssetId!=null) throw Failure.Invalid("links");
            if(input.Kind=="playlist")
            {
                if(input.Links.Length!=1) throw Failure.Invalid("links");
                rows=await reader.Playlist(YoutubeKey(input.Links[0],true),ct);
            }
            else rows=input.Links.Distinct().Select((url,i)=>new ImportRow($"Video {i+1}",url)).ToArray();
        }
        else
        {
            if(input.Kind is not ("pdf" or "csv" or "xlsx") || input.AssetId is not Guid asset)
                throw Failure.Invalid("assetId");
            var file=await files.Resolve(actor,asset,false,ct);
            await store.CheckSource(actor, course, asset,ct);
            if(file.Provider=="drive" && input.Kind!="pdf") throw Failure.Invalid("assetId");
            rows=await reader.Read(file,input.Kind,ct);
        }
        return await store.Preview(actor,course,input,rows,ct);
    }

    public Task<string> Commit(Guid actor,Guid id,ImportCommit input,CancellationToken ct)
    {
        if(input.Rows is not {Length:>0 and <=500}) throw Failure.Invalid("rows");
        foreach(var row in input.Rows)
        {
            if(row is null || !string.IsNullOrWhiteSpace(row.Error) || string.IsNullOrWhiteSpace(row.Title)
                || row.Title.Length>255 || row.Title.Any(char.IsControl)) throw Failure.Invalid("rows");
            if(row.Question is JsonElement question)
            {
                if(row.Url!=null || string.IsNullOrWhiteSpace(question.GetProperty("prompt").GetString()) ||
                  question.GetProperty("type").GetString() is not ("single" or "multiple" or "text" or "matching" or "ordering" or "speaking" or "writing" or "file") ||
                  question.GetProperty("resources").GetArrayLength()!=0 || question.GetProperty("tags").ValueKind!=JsonValueKind.Array)
                    throw Failure.Invalid("question");
            }
            else if(row.Url!=null) YoutubeKey(row.Url,false);
        }
        return store.Commit(actor,id,input.Rows,ct);
    }
}
