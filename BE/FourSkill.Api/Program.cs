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
builder.Services.AddDbContext<FourSkillDb>(options => options.UseNpgsql(connectionString));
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

var app = builder.Build();
app.Use(async (context, next) =>
{
    try
    {
        await next(context);
    }
    catch (Exception ex) when (!context.Response.HasStarted && !context.RequestAborted.IsCancellationRequested)
    {
        if (ex is ApiProblem problem)
        {
            await problem.ToResult(context).ExecuteAsync(context);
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
app.MapGet("/health/ready", async (FourSkillDb db, CancellationToken ct) =>
    await db.Database.CanConnectAsync(ct)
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
            throw new ApiProblem(403, "ACCESS_DENIED", "Nguồn yêu cầu không được phép.");
    }
    if (context.GetEndpoint()?.Metadata.GetMetadata<AnonymousAccountRoute>() is null)
    {
        var accounts = context.RequestServices.GetRequiredService<Accounts>();
        var userId = await accounts.AuthenticateAsync(context, context.RequestAborted);
        if (userId is null) throw new ApiProblem(401, "SESSION_REQUIRED", "Bạn cần đăng nhập.");
        context.User = new ClaimsPrincipal(new ClaimsIdentity(
            [new Claim(ClaimTypes.NameIdentifier, userId.Value.ToString())], "Session"));
    }
    return await next(invocation);
});
AccountEndpoints.Map(api);
CatalogEndpoints.Map(api);

app.Run();

internal sealed class AnonymousAccountRoute;

internal sealed class ApiProblem(int status, string code, string message, string? field = null) : Exception(message)
{
    public IResult ToResult(HttpContext context) => Response(context, status, code, Message, field);
    public static IResult Response(HttpContext context, int status, string code, string message, string? field = null) =>
        Results.Json(new { code, message, traceId = context.TraceIdentifier,
            errors = field is null ? [] : new[] { new { field, message } } }, statusCode: status);

    public static ApiProblem Invalid(string field) => new(422, "VALIDATION_FAILED", "Giá trị không hợp lệ.", field);
    public static Guid User(HttpContext context) => Guid.Parse(context.User.FindFirstValue(ClaimTypes.NameIdentifier)!);
    public static IResult Json(string? json) => json is null
        ? throw new ApiProblem(404, "NOT_FOUND", "Không tìm thấy nội dung.")
        : Results.Content(json, "application/json", System.Text.Encoding.UTF8);
}
