using System.IO.Compression;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Web;
using ExcelDataReader;
using FourSkill.Application;
using Microsoft.Extensions.Configuration;
using Microsoft.VisualBasic.FileIO;

namespace FourSkill.Infrastructure;

internal sealed class ImportReader(IObjects storage,IConfiguration config,IHttpClientFactory clients) : IImportReader
{
    public async Task<ImportRow[]> Playlist(string playlistId,CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(config["Youtube:ApiKey"]))
            throw new Failure(409,"PLAYLIST_UNAVAILABLE","Hãy gửi danh sách liên kết hoặc cấu hình YouTube API.");
        using var client=clients.CreateClient("playlist");
        client.DefaultRequestHeaders.Add("X-Goog-Api-Key",config["Youtube:ApiKey"]!);
        var rows=new List<ImportRow>();
        string? cursor=null;
        do
        {
            var uri="https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=50&playlistId="
                +playlistId+"&pageToken="+Uri.EscapeDataString(cursor??"");
            using var result=await client.GetAsync(uri,ct);
            if(!result.IsSuccessStatusCode) throw Failure.Invalid("links");
            using var body=JsonDocument.Parse(await result.Content.ReadAsStreamAsync(ct));
            foreach(var item in body.RootElement.GetProperty("items").EnumerateArray())
            {
                var snippet=item.GetProperty("snippet");
                var id=snippet.GetProperty("resourceId").GetProperty("videoId").GetString();
                rows.Add(new(snippet.GetProperty("title").GetString()!,"https://youtu.be/"+id));
            }
            cursor=body.RootElement.TryGetProperty("nextPageToken",out var next)?next.GetString():null;
        } while(cursor!=null && rows.Count<=500);
        if(rows.Count is 0 or >500) throw Failure.Invalid("links");
        return rows.ToArray();
    }

    public async Task<ImportRow[]> Read(FileRecord source,string kind,CancellationToken ct)
    {
        if(kind=="pdf" && source.Mime=="application/pdf") return [new(source.Name)];
        if(source.Bytes>5_000_000 || (kind=="csv" && source.Mime!="text/csv") ||
          (kind=="xlsx" && !source.Mime.EndsWith("spreadsheetml.sheet"))) throw Failure.Invalid("assetId");

        await using var stream=await storage.Open(source,ct);
        using var data=new MemoryStream();
        await stream.CopyToAsync(data,ct);
        data.Position=0;
        try
        {
            var rows=(kind=="csv"?Csv(data):Excel(data)).Take(502).ToList();
            if(rows.Count is <2 or >501) throw Failure.Invalid("rows");
            var headers=rows[0].Select(h=>h.Trim().TrimStart('\uFEFF').ToLowerInvariant()).ToArray();
            if(headers.Distinct().Count()!=headers.Length || !headers.Contains("title")) throw Failure.Invalid("header");
            return rows.Skip(1).Select(values=>ConvertRow(headers,values)).ToArray();
        }
        catch(Exception e) when(e is InvalidDataException or MalformedLineException or ExcelDataReader.Exceptions.ExcelReaderException or System.Xml.XmlException)
        {throw Failure.Invalid("assetId");}
    }

    private static IEnumerable<string[]> Csv(Stream data)
    {
        using var parser=new TextFieldParser(data,System.Text.Encoding.UTF8);
        parser.SetDelimiters(",");
        while(!parser.EndOfData) yield return parser.ReadFields()!;
    }

    private static IEnumerable<string[]> Excel(Stream data)
    {
        using(var zip=new ZipArchive(data,ZipArchiveMode.Read,true))
        {
            if(zip.Entries.Count>1500 || zip.Entries.Sum(e=>e.Length)>20000000) throw Failure.Invalid("assetId");
        }
        data.Position=0;
        using var reader=ExcelReaderFactory.CreateOpenXmlReader(data);
        while(reader.Read())
        {
            if(reader.FieldCount>64) throw Failure.Invalid("rows");
            yield return Enumerable.Range(0,reader.FieldCount).Select(i=>reader.GetValue(i)?.ToString()??"").ToArray();
        }
    }

    private static ImportRow ConvertRow(string[] headers,string[] values)
    {
        string Get(string field)=>values.ElementAtOrDefault(Array.IndexOf(headers,field))?.Trim()??"";
        var title=Get("title");
        if(Get("url") is {Length:>0} url) return new(title,url);
        if(Get("prompt").Length==0) return new(title,Error:"Thiếu prompt hoặc url");
        var options=new[]{"a","b","c","d"}.Where(k=>Get(k)!="").Select(k=>new {key=k.ToUpperInvariant(),text=Get(k)}).ToArray();
        var answer=Get("answer").Split('|',StringSplitOptions.TrimEntries|StringSplitOptions.RemoveEmptyEntries);
        var question=JsonSerializer.SerializeToElement(new {type=Get("type")==""?"single":Get("type"),
            prompt=Get("prompt"),options,answer,explanation=Get("explanation"),tags=Array.Empty<string>(),resources=Array.Empty<string>()});
        return new(title,Question:question);
    }
}
