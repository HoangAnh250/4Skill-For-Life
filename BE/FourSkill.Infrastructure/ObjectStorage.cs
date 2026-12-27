using Amazon.S3;
using Amazon.S3.Model;
using Amazon.Runtime;
using FourSkill.Application;
using Microsoft.Extensions.Configuration;
using System.Net;

namespace FourSkill.Infrastructure;

// Cloudflare R2 production storage. The client never sees the API credentials.
internal sealed class R2Storage : IObjects, IDisposable
{
    private readonly AmazonS3Client client;
    private readonly string bucket;
    public string Prefix => "files/";
    public R2Storage(IConfiguration config)
    {
        string Setting(string key) => config["R2:"+key] is {Length:>0} value
            ? value : throw new InvalidOperationException($"Missing R2:{key}");
        var account=Setting("AccountId");
        if(!System.Text.RegularExpressions.Regex.IsMatch(account,"^[a-fA-F0-9]{32}$"))
            throw new InvalidOperationException("Invalid R2 account.");
        bucket=Setting("Bucket");
        client=new AmazonS3Client(Setting("AccessKeyId"),Setting("SecretAccessKey"), new AmazonS3Config
        {
            ServiceURL=$"https://{account}.r2.cloudflarestorage.com",
            ForcePathStyle=true, AuthenticationRegion="auto",
            RequestChecksumCalculation=RequestChecksumCalculation.WHEN_REQUIRED
        });
    }
    public async Task Write(FileRecord file,Stream content,CancellationToken ct)
    {
        if(!file.Key.StartsWith(Prefix,StringComparison.Ordinal)) throw Failure.Invalid("provider");
        try
        {
            var request=new PutObjectRequest
            {
                BucketName=bucket, Key=file.Key, InputStream=content,ContentType=file.Mime,
                AutoCloseStream=false,AutoResetStreamPosition=false,IfNoneMatch="*",
                DisablePayloadSigning=true,UseChunkEncoding=false
            };
            request.Headers.ContentLength=file.Bytes;
            await client.PutObjectAsync(request,ct);
        }
        catch(AmazonS3Exception ex) when(ex.StatusCode==HttpStatusCode.PreconditionFailed)
        {throw LocalStorage.Conflict();}
    }

    public async Task<bool> Exists(FileRecord file,CancellationToken ct)
    {
        try
        {
            var meta=await client.GetObjectMetadataAsync(bucket,file.Key,ct);
            return meta.ContentLength==file.Bytes && meta.Headers.ContentType==file.Mime;
        }
        catch(AmazonS3Exception e) when(e.StatusCode==HttpStatusCode.NotFound) {return false;}
    }

    public async Task<Stream> Open(FileRecord file,CancellationToken ct)
    {
        var result=await client.GetObjectAsync(bucket,file.Key,ct);
        return result.ResponseStream;
    }
    public void Dispose()=>client.Dispose();
}

internal sealed class LocalStorage(string directory) : IObjects
{
    public string Prefix=>"dev/";
    public static Failure Conflict()=>new(409,"ALREADY_UPLOADED","Dữ liệu đã tải lên, hãy xác nhận phiên.");
    private string Location(FileRecord file)
    {
        if(!file.Key.StartsWith(Prefix,StringComparison.Ordinal) || !Guid.TryParseExact(file.Key[Prefix.Length..],"N",out var id))
            throw new Failure(409,"WRONG_STORAGE","Hãy kiểm tra cấu hình kho lưu trữ.");
        return Path.Combine(directory,id.ToString("N"));
    }

    public async Task Write(FileRecord file,Stream content,CancellationToken ct)
    {
        var final=Location(file);
        Directory.CreateDirectory(directory);
        var temp=Path.Combine(directory,Path.GetRandomFileName());
        await using(var stream=new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None,81920,true))
        {
            try
            {
                await content.CopyToAsync(stream,ct);
                if(stream.Length!=file.Bytes) throw Failure.Invalid("bytes");
                await stream.FlushAsync(ct);
            }
            catch
            {
                await stream.DisposeAsync();
                File.Delete(temp);
                throw;
            }
        }
        try { File.Move(temp,final); }
        catch(IOException) when(File.Exists(final)){throw Conflict();}
        finally { File.Delete(temp); }
    }

    public Task<Stream> Open(FileRecord file,CancellationToken ct)
    {
        if(!File.Exists(Location(file))) throw DatabaseErrors.Missing();
        return Task.FromResult<Stream>(File.OpenRead(Location(file)));
    }
    public Task<bool> Exists(FileRecord file,CancellationToken ct)
    {
        var info=new FileInfo(Location(file));
        return Task.FromResult(info.Exists && info.Length==file.Bytes);
    }
}
