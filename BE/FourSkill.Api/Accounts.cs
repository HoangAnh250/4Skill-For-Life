using System.Net.Mail;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Identity;
using Npgsql;

namespace FourSkill.Api;

internal sealed record Login(string Identifier, string Password, bool? Remember);
internal sealed record Register(string InviteCode, string Username, string Email, string Password, string FullName);
internal sealed record Account(Guid Id, string Hash);

internal static class AccountEndpoints
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow
    };

    public static void Map(RouteGroupBuilder api)
    {
        api.MapPost("/auth/register", async (HttpContext ctx, Accounts accounts, CancellationToken ct) =>
        {
            var request = await Body<Register>(ctx, ct);
            return ApiProblem.Json(await accounts.RegisterAsync(ctx, request, ct));
        }).WithName("register").WithMetadata(new AnonymousAccountRoute()).RequireRateLimiting("auth");
        api.MapPost("/auth/login", async (HttpContext ctx, Accounts accounts, CancellationToken ct) =>
        {
            var request = await Body<Login>(ctx, ct);
            return ApiProblem.Json(await accounts.LoginAsync(ctx, request, ct));
        }).WithName("login").WithMetadata(new AnonymousAccountRoute()).RequireRateLimiting("auth");
        api.MapPost("/auth/logout", async (HttpContext ctx, Accounts accounts, CancellationToken ct) =>
        {
            await accounts.LogoutAsync(ctx, ct);
            return Results.NoContent();
        }).WithName("logout");
        api.MapGet("/me", async (HttpContext ctx, Accounts accounts, CancellationToken ct) =>
            ApiProblem.Json(await accounts.ProfileAsync(ApiProblem.User(ctx), ct))).WithName("getProfile");
    }

    private static async Task<T> Body<T>(HttpContext ctx, CancellationToken ct)
    {
        if (!ctx.Request.HasJsonContentType()) throw new ApiProblem(400, "BAD_REQUEST", "Cần gửi dữ liệu JSON.");
        try
        {
            return await ctx.Request.ReadFromJsonAsync<T>(Json, ct)
                ?? throw new ApiProblem(400, "BAD_REQUEST", "Thiếu dữ liệu yêu cầu.");
        }
        catch (JsonException)
        {
            throw new ApiProblem(400, "BAD_REQUEST", "Dữ liệu JSON không hợp lệ.");
        }
    }
}

internal sealed class Accounts(FourSkillDb db, IPasswordHasher<Account> hasher)
{
    private const string Cookie = "__Host-4sfl";
    private static readonly TimeSpan SessionLifetime = TimeSpan.FromHours(12);
    private static readonly TimeSpan PersistentLifetime = TimeSpan.FromDays(30);
    private static readonly Account Dummy = new(Guid.Empty, new PasswordHasher<Account>()
        .HashPassword(new Account(Guid.Empty, ""), Convert.ToHexString(RandomNumberGenerator.GetBytes(32))));

    internal static byte[] Digest(string value) => SHA256.HashData(Encoding.UTF8.GetBytes(value));

    public async Task<Guid?> AuthenticateAsync(HttpContext ctx, CancellationToken ct)
    {
        var token = ctx.Request.Cookies[Cookie];
        if (token?.Length != 64) return null;
        var connection = await db.OpenAsync(ct);
        await using var cmd = connection.Command("""
            SELECT user_id FROM learning.auth_tokens
            WHERE digest=@digest AND purpose='session' AND revoked_at IS NULL AND expires_at > now()
            """, ("digest", Digest(token)));
        return await cmd.ExecuteScalarAsync(ct) is Guid userId ? userId : null;
    }

    public Task<string?> ProfileAsync(Guid id, CancellationToken ct) => db.ReadJsonAsync("""
        SELECT (jsonb_strip_nulls(jsonb_build_object('goals',u.goals->'goals',
                  'dailyMinutes',u.goals->'dailyMinutes','dailyWords',u.goals->'dailyWords',
                  'weak',u.goals->'weak','priority',u.goals->'priority','weekdays',u.goals->'weekdays',
                  'avatarId',u.avatar_id,'birthDate',u.birth_date,'level',u.level))
                || jsonb_build_object('id',u.id,'username',u.username,'email',u.email,'role',u.role,
                  'fullName',u.full_name,'timeZone',u.timezone,'onboarding',u.onboarding,
                  'scores',coalesce((SELECT jsonb_agg(jsonb_build_object(
                    'skill',s.skill,'current',s.current_score,'target',s.target_score) ORDER BY s.skill)
                    FROM learning.skill_scores s WHERE s.user_id=u.id),'[]')))::text
        FROM learning.users u WHERE u.id=@id
        """, ct, ("id", id));

    public async Task<string?> RegisterAsync(HttpContext ctx, Register input, CancellationToken ct)
    {
        var code = CheckText(input.InviteCode, "inviteCode");
        var username = CheckText(input.Username, "username");
        if (username.Contains('@')) throw ApiProblem.Invalid("username");
        var email = CheckText(input.Email, "email");
        if (!MailAddress.TryCreate(email, out var parsed) || parsed.Address != email)
            throw ApiProblem.Invalid("email");
        var name = CheckText(input.FullName, "fullName");
        CheckPassword(input.Password, 12);
        var account = new Account(Guid.NewGuid(), "");
        var hash = hasher.HashPassword(account, input.Password);
        var connection = await db.OpenAsync(ct);
        await using var tx = await connection.BeginTransactionAsync(ct);
        await using var inviteQuery = connection.Command("""
            SELECT id,max_uses,expires_at IS NOT NULL AND expires_at<=now(),disabled_at IS NOT NULL
            FROM learning.invites WHERE code_digest=@digest FOR UPDATE
            """, ("digest", Digest(code)));
        inviteQuery.Transaction = tx;
        Guid invite;
        int maxUses;
        await using (var row = await inviteQuery.ExecuteReaderAsync(ct))
        {
            if (!await row.ReadAsync(ct) || row.GetBoolean(2) || row.GetBoolean(3))
                throw UnavailableInvite();
            invite = row.GetGuid(0);
            maxUses = row.GetInt32(1);
        }
        await using var countQuery = connection.Command(
            "SELECT count(*) FROM learning.invite_uses WHERE invite_id=@invite", ("invite", invite));
        countQuery.Transaction = tx;
        if ((long)(await countQuery.ExecuteScalarAsync(ct))! >= maxUses) throw UnavailableInvite();

        await using var insert = connection.Command("""
            INSERT INTO learning.users(id,username,email,password_hash,full_name)
            VALUES(@id,@username,@email,@hash,@name);
            INSERT INTO learning.invite_uses(user_id,invite_id) VALUES(@id,@invite)
            """, ("id", account.Id), ("username", username), ("email", email),
            ("hash", hash), ("name", name), ("invite", invite));
        insert.Transaction = tx;
        try { await insert.ExecuteNonQueryAsync(ct); }
        catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.UniqueViolation)
        {
            throw new ApiProblem(409, "ACCOUNT_EXISTS", "Tên đăng nhập hoặc email đã được sử dụng.");
        }
        await RevokeAsync(connection, tx, ctx.Request.Cookies[Cookie], ct);
        var session = await SaveSessionAsync(connection, tx, account.Id, false, ct);
        await tx.CommitAsync(ct);
        SetCookie(ctx, session, false);
        return await ProfileAsync(account.Id, ct);
    }

    public async Task<string?> LoginAsync(HttpContext ctx, Login input, CancellationToken ct)
    {
        var identifier = CheckText(input.Identifier, "identifier");
        if (input.Remember is null) throw ApiProblem.Invalid("remember");
        CheckPassword(input.Password, 1);
        var connection = await db.OpenAsync(ct);
        var column = identifier.Contains('@') ? "email" : "username";
        await using var query = connection.Command(
            $"SELECT id,password_hash FROM learning.users WHERE lower(btrim({column}))=lower(@identifier)",
            ("identifier", identifier));
        Account? account = null;
        await using (var row = await query.ExecuteReaderAsync(ct))
            if (await row.ReadAsync(ct)) account = new Account(row.GetGuid(0), row.GetString(1));
        var candidate = account ?? Dummy;
        if (hasher.VerifyHashedPassword(candidate, candidate.Hash, input.Password) == PasswordVerificationResult.Failed || account is null)
            throw new ApiProblem(401, "INVALID_CREDENTIALS", "Thông tin đăng nhập không chính xác.");

        await using var tx = await connection.BeginTransactionAsync(ct);
        await RevokeAsync(connection, tx, ctx.Request.Cookies[Cookie], ct);
        var session = await SaveSessionAsync(connection, tx, account.Id, input.Remember.Value, ct);
        await tx.CommitAsync(ct);
        SetCookie(ctx, session, input.Remember.Value);
        return await ProfileAsync(account.Id, ct);
    }

    public async Task LogoutAsync(HttpContext ctx, CancellationToken ct)
    {
        await RevokeAsync(await db.OpenAsync(ct), null, ctx.Request.Cookies[Cookie], ct);
        ctx.Response.Cookies.Delete(Cookie, CookieSettings(false));
    }

    private static async Task RevokeAsync(NpgsqlConnection connection, NpgsqlTransaction? tx,
        string? token, CancellationToken ct)
    {
        if (token?.Length != 64) return;
        await using var cmd = connection.Command("""
            UPDATE learning.auth_tokens SET revoked_at=now()
            WHERE digest=@digest AND purpose='session' AND revoked_at IS NULL
            """, ("digest", Digest(token)));
        cmd.Transaction = tx;
        await cmd.ExecuteNonQueryAsync(ct);
    }

    private static async Task<string> SaveSessionAsync(NpgsqlConnection connection, NpgsqlTransaction tx,
        Guid userId, bool remember, CancellationToken ct)
    {
        var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
        await using var cmd = connection.Command("""
            INSERT INTO learning.auth_tokens(digest,user_id,purpose,expires_at)
            VALUES(@digest,@id,'session',@expiry)
            """, ("digest", Digest(token)), ("id", userId),
            ("expiry", DateTime.UtcNow + (remember ? PersistentLifetime : SessionLifetime)));
        cmd.Transaction = tx;
        await cmd.ExecuteNonQueryAsync(ct);
        return token;
    }

    private static CookieOptions CookieSettings(bool remember) => new()
    {
        Secure = true, HttpOnly = true, Path = "/", SameSite = SameSiteMode.Lax,
        MaxAge = remember ? PersistentLifetime : null
    };

    private static void SetCookie(HttpContext ctx, string token, bool remember) =>
        ctx.Response.Cookies.Append(Cookie, token, CookieSettings(remember));

    private static string CheckText(string? value, string field) =>
        value?.Trim() is { Length: > 0 and <= 255 } valid && !valid.Any(char.IsControl)
            ? valid : throw ApiProblem.Invalid(field);
    private static void CheckPassword(string? value, int min)
    {
        if (value is null || value.Length < min || value.Length > 128) throw ApiProblem.Invalid("password");
    }
    private static ApiProblem UnavailableInvite() =>
        new(410, "INVITE_UNAVAILABLE", "Mã mời không còn hiệu lực.");
}
