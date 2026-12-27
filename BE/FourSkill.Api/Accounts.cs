using System.Text.Json;
using System.Text.Json.Serialization;
using FourSkill.Application;
namespace FourSkill.Api;

internal static class AccountEndpoints
{
    internal const string Cookie = "__Host-4sfl";
    private static readonly TimeSpan PersistentLifetime = TimeSpan.FromDays(30);
    private static CookieOptions CookieSettings(bool remember) => new()
    {
        Secure = true, HttpOnly = true, Path = "/", SameSite = SameSiteMode.Lax,
        MaxAge = remember ? PersistentLifetime : null
    };

    private static void SetCookie(HttpContext ctx, string token, bool remember) =>
        ctx.Response.Cookies.Append(Cookie, token, CookieSettings(remember));

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow
    };

    public static void Map(RouteGroupBuilder api)
    {
        api.MapPost("/auth/register", async (HttpContext ctx, Accounts accounts, CancellationToken ct) =>
        {
            var request = await Body<Register>(ctx, ct);
            var session = await accounts.RegisterAsync(ctx.Request.Cookies[Cookie], request, ct);
            SetCookie(ctx, session.Token, false);
            return ApiProblem.Json(session.Profile);
        }).WithName("register").WithMetadata(new AnonymousAccountRoute()).RequireRateLimiting("auth");
        api.MapPost("/auth/login", async (HttpContext ctx, Accounts accounts, CancellationToken ct) =>
        {
            var request = await Body<Login>(ctx, ct);
            var session = await accounts.LoginAsync(ctx.Request.Cookies[Cookie], request, ct);
            SetCookie(ctx, session.Token, request.Remember!.Value);
            return ApiProblem.Json(session.Profile);
        }).WithName("login").WithMetadata(new AnonymousAccountRoute()).RequireRateLimiting("auth");
        api.MapPost("/auth/logout", async (HttpContext ctx, Accounts accounts, CancellationToken ct) =>
        {
            await accounts.LogoutAsync(ctx.Request.Cookies[Cookie], ct);
            ctx.Response.Cookies.Delete(Cookie, CookieSettings(false));
            return Results.NoContent();
        }).WithName("logout");
        api.MapGet("/me", async (HttpContext ctx, Accounts accounts, CancellationToken ct) =>
            ApiProblem.Json(await accounts.ProfileAsync(ApiProblem.User(ctx), ct))).WithName("getProfile");
    }

    private static async Task<T> Body<T>(HttpContext ctx, CancellationToken ct)
    {
        if (!ctx.Request.HasJsonContentType()) throw new Failure(400, "BAD_REQUEST", "Cần gửi dữ liệu JSON.");
        try
        {
            return await ctx.Request.ReadFromJsonAsync<T>(Json, ct)
                ?? throw new Failure(400, "BAD_REQUEST", "Thiếu dữ liệu yêu cầu.");
        }
        catch (JsonException)
        {
            throw new Failure(400, "BAD_REQUEST", "Dữ liệu JSON không hợp lệ.");
        }
    }
}

