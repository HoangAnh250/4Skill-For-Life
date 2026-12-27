using System.Security.Cryptography;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Http.Features;
using FourSkill.Application;

namespace FourSkill.Api;

internal static class FileEndpoints
{
    public static void Map(WebApplication app,RouteGroupBuilder api)
    {
        var signing=app.Services.GetRequiredService<IDataProtectionProvider>()
            .CreateProtector("4skill.media.ticket.v1").ToTimeLimitedDataProtector();
        var baseUrl=app.Configuration["Media:PublicBaseUrl"]?.TrimEnd('/');
        if(baseUrl==null && app.Environment.IsDevelopment()) baseUrl="https://localhost:7248";
        if(!Uri.TryCreate(baseUrl,UriKind.Absolute,out var endpoint)||endpoint.Scheme!="https")
            throw new InvalidOperationException("Configure Media:PublicBaseUrl with the HTTPS browser origin.");

        string Sign(Guid user,Guid id,string action,DateTimeOffset expiry)=>
            $"{baseUrl}/api/v1/media/{signing.Protect($"{user}/{id}/{action}",expiry)}";

        Ticket Verify(string value)
        {
            try
            {
                var parts=signing.Unprotect(value,out _).Split('/');
                return new(Guid.Parse(parts[0]),Guid.Parse(parts[1]),parts[2]);
            }
            catch(CryptographicException){throw Files.Denied();}
        }

        async Task<IResult> Reserve(HttpContext ctx, Files files,Guid? course,string purpose, UploadInput input,CancellationToken ct)
        {
            var user=ApiProblem.User(ctx);
            var slot=await files.Prepare(user,course,purpose,input,ct);
            return Results.Json(new {slot.Id,slot.ExpiresAt,slot.ContentType,putUrl=Sign(user,slot.Id,"put",slot.ExpiresAt)},statusCode:201);
        }
        api.MapPost("/courses/{courseId:guid}/uploads",(HttpContext ctx,Files files,Guid courseId,UploadInput body,CancellationToken ct)=>
            Reserve(ctx,files,courseId,"course",body,ct)).WithName("prepareUpload");
        api.MapPost("/me/uploads",(HttpContext ctx,Files files,string purpose,UploadInput body,CancellationToken ct)=>
            Reserve(ctx,files,null,purpose,body,ct)).WithName("preparePrivateUpload");
        api.MapPost("/uploads/{id:guid}/complete",async(HttpContext ctx,Files files,Guid id,CancellationToken ct)=>
            Results.Content(await files.Finish(ApiProblem.User(ctx),id,ct),"application/json",System.Text.Encoding.UTF8,201)).WithName("finishUpload");
        api.MapPost("/assets/{id:guid}/access",async(HttpContext ctx,Guid id,Files files,AssetAccess body,CancellationToken ct)=>
        {
            var user=ApiProblem.User(ctx);
            var file=await files.Access(user,id,body.Action,ct);
            if(file.Provider=="drive")
            {
                var url="https://drive.google.com/file/d/"+Uri.EscapeDataString(file.Key)+"/view";
                return Results.Ok(new {url,expiresAt=(DateTimeOffset?)null,mode="external"});
            }
            var expiresAt=DateTimeOffset.UtcNow.AddMinutes(10);
            return Results.Ok(new {url=Sign(user,id,body.Action,expiresAt),expiresAt,mode="stream"});
        }).WithName("requestAccess");

        // Signed short-lived capabilities. Browser PUT omits cookies.
        var media=app.MapGroup("/api/v1/media").RequireCors("Media");
        media.MapPut("/{token}",async (HttpContext context,string token,Files files,CancellationToken ct)=>
        {
            var ticket=Verify(token);
            var limit=context.Features.Get<IHttpMaxRequestBodySizeFeature>();
            if(limit is {IsReadOnly:false}) limit.MaxRequestBodySize=1_000_000_000;
            await files.Put(ticket,context.Request.Body,context.Request.ContentLength,context.Request.ContentType,ct);
            return Results.NoContent();
        });
        media.MapGet("/{token}",async(HttpContext context,string token,Files files,CancellationToken ct)=>
        {
            var ticket=Verify(token);
            var (data,file)=await files.Read(ticket,ct);
            context.Response.Headers.CacheControl="private, no-store";
            context.Response.Headers.XContentTypeOptions="nosniff";
            context.Response.Headers.ContentSecurityPolicy="default-src 'none'; sandbox";
            return Results.Stream(data,file.Mime,ticket.Action=="download"?file.Name:null,enableRangeProcessing:true);
        });
    }
}
