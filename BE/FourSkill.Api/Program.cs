using FourSkill.Application;
using FourSkill.Infrastructure;
using System.Security.Claims;
using System.Threading.RateLimiting;
using FourSkill.Api;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Npgsql;

var builder = WebApplication.CreateBuilder(args);
var connectionString = builder.Configuration.GetConnectionString("Learning")
    ?? throw new InvalidOperationException("Set ConnectionStrings:Learning before running.");

if (args is ["migrate"])
{
    await SchemaMigrator.ApplyAsync(connectionString, CancellationToken.None);
    return;
}
if (args is ["seed-dev"])
{
    if (!builder.Environment.IsDevelopment())
        throw new InvalidOperationException("The seed command requires the Development environment.");
    await DevelopmentSeed.RunAsync(connectionString, builder.Configuration, CancellationToken.None);
    return;
}

builder.WebHost.ConfigureKestrel(options => options.Limits.MaxRequestBodySize = 64 * 1024);
builder.Services.AddInfrastructure(connectionString);
builder.Services.AddScoped<Catalog>();
builder.Services.AddScoped<Accounts>();
builder.Services.AddScoped<IPasswordHasher<Account>, PasswordHasher<Account>>();
builder.Services.AddRateLimiter(options =>
{
    options.OnRejected = async (ctx, ct) =>
        await ApiProblem.Response(ctx.HttpContext, 429, "RATE_LIMITED", "Thử lại sau ít phút.").ExecuteAsync(ctx.HttpContext);
    options.AddPolicy("auth", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 20, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
});

builder.Services.AddScoped<Files>();
builder.Services.AddDataProtection();
var origins = builder.Configuration.GetSection("BrowserOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(cors => cors.AddPolicy("Media", policy => policy
    .WithOrigins(origins)
    .WithMethods("GET", "HEAD", "PUT")
    .WithHeaders("Content-Type", "Range")
    .WithExposedHeaders("Content-Range", "Accept-Ranges", "Content-Length")));

var app = builder.Build();
app.UseRouting();
app.UseCors();
app.Use(async (context, next) =>
{
    try
    {
        await next(context);
    }
    catch (Exception ex) when (!context.Response.HasStarted && !context.RequestAborted.IsCancellationRequested)
    {
        if (ex is Failure problem)
        {
            await ApiProblem.Response(context, problem.Status, problem.Code, problem.Message, problem.Field).ExecuteAsync(context);
            return;
        }
        if (ex is KeyNotFoundException or InvalidOperationException && ex.Source=="System.Text.Json" || ex is FormatException or System.Text.Json.JsonException or OverflowException)
        {
            await ApiProblem.Response(context,422,"VALIDATION_FAILED","Dữ liệu không hợp lệ.","body").ExecuteAsync(context);
            return;
        }
        if (ex is BadHttpRequestException)
        {
            await ApiProblem.Response(context, 400, "BAD_REQUEST", "Yêu cầu không hợp lệ.").ExecuteAsync(context);
            return;
        }
        // Log the type and trace ID only. Exception text can contain user input.
        app.Logger.LogError("Request {TraceId} failed ({ExceptionType}).", context.TraceIdentifier, ex.GetType().Name);
        await ApiProblem.Response(context, 500, "INTERNAL_ERROR", "Máy chủ gặp lỗi.").ExecuteAsync(context);
    }
});
app.UseRateLimiter();
app.UseStatusCodePages(async status =>
{
    var context = status.HttpContext;
    if (!context.Request.Path.StartsWithSegments("/api/v1")) return;
    var code = context.Response.StatusCode;
    await ApiProblem.Response(context, code, code == 404 ? "NOT_FOUND" : "BAD_REQUEST",
        code == 404 ? "Không tìm thấy nội dung." : "Yêu cầu không hợp lệ.").ExecuteAsync(context);
});
app.MapGet("/health/ready", async (IReadiness db, CancellationToken ct) =>
    await db.ReadyAsync(ct)
        ? Results.Ok(new { status = "ready" }) : Results.StatusCode(503));
var api = app.MapGroup("/api/v1");
api.AddEndpointFilter(async (invocation, next) =>
{
    var context = invocation.HttpContext;
    context.Response.Headers.CacheControl = "no-store";
    if (!HttpMethods.IsGet(context.Request.Method))
    {
        var origin = context.Request.Headers.Origin.ToString();
        var allowed = app.Configuration.GetSection("BrowserOrigins").Get<string[]>() ?? [];
        var ownOrigin = $"{context.Request.Scheme}://{context.Request.Host}";
        if (context.Request.Headers["Sec-Fetch-Site"] == "cross-site" ||
            (origin.Length > 0 && origin != ownOrigin && !allowed.Contains(origin, StringComparer.OrdinalIgnoreCase)))
            throw new Failure(403, "ACCESS_DENIED", "Nguồn yêu cầu không được phép.");
    }
    if (context.GetEndpoint()?.Metadata.GetMetadata<AnonymousAccountRoute>() is null)
    {
        var accounts = context.RequestServices.GetRequiredService<Accounts>();
        var userId = await accounts.AuthenticateAsync(context.Request.Cookies[AccountEndpoints.Cookie], context.RequestAborted);
        if (userId is null) throw new Failure(401, "SESSION_REQUIRED", "Bạn cần đăng nhập.");
        context.User = new ClaimsPrincipal(new ClaimsIdentity(
            [new Claim(ClaimTypes.NameIdentifier, userId.Value.ToString())], "Session"));
    }
    return await next(invocation);
});
AccountEndpoints.Map(api);
FileEndpoints.Map(app,api);
AuthoringEndpoints.Map(api);
CatalogEndpoints.Map(api);

app.Run();

internal sealed class AnonymousAccountRoute;

internal static class ApiProblem
{

    public static IResult Response(HttpContext context, int status, string code, string message, string? field = null) =>
        Results.Json(new { code, message, traceId = context.TraceIdentifier,
            errors = field is null ? [] : new[] { new { field, message } } }, statusCode: status);

    public static Guid User(HttpContext context) => Guid.Parse(context.User.FindFirstValue(ClaimTypes.NameIdentifier)!);
    public static IResult Json(string? json) => json is null
        ? throw new Failure(404, "NOT_FOUND", "Không tìm thấy nội dung.")
        : Results.Content(json, "application/json", System.Text.Encoding.UTF8);
}
