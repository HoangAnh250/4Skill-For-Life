using Npgsql;
using System.Security.Cryptography;
using static FourSkill.Application.Accounts;
using FourSkill.Application;
namespace FourSkill.Infrastructure;

internal sealed class AccountStore(FourSkillDb db) : IAccountStore
{
    private static readonly TimeSpan SessionLifetime = TimeSpan.FromHours(12);
    private static readonly TimeSpan PersistentLifetime = TimeSpan.FromDays(30);
    public async Task<Guid?> AuthenticateAsync(string? token, CancellationToken ct)
    {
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

    public async Task<string> CreateAsync(string? previous, Account account, string code, string username, string email, string name, CancellationToken ct)
    {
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
            ("hash", account.Hash), ("name", name), ("invite", invite));
        insert.Transaction = tx;
        try { await insert.ExecuteNonQueryAsync(ct); }
        catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.UniqueViolation)
        {
            throw new Failure(409, "ACCOUNT_EXISTS", "Tên đăng nhập hoặc email đã được sử dụng.");
        }
        await RevokeAsync(connection, tx, previous, ct);
        var session = await SaveSessionAsync(connection, tx, account.Id, false, ct);
        await tx.CommitAsync(ct);
        return session;
    }

    public async Task<Account?> FindAsync(string identifier, CancellationToken ct)
    {
        var connection = await db.OpenAsync(ct);
        var column = identifier.Contains('@') ? "email" : "username";
        await using var query = connection.Command(
            $"SELECT id,password_hash FROM learning.users WHERE lower(btrim({column}))=lower(@identifier)",
            ("identifier", identifier));
        Account? account = null;
        await using (var row = await query.ExecuteReaderAsync(ct))
            if (await row.ReadAsync(ct)) account = new Account(row.GetGuid(0), row.GetString(1));
        return account;
    }

    public async Task<string> RotateAsync(Guid id, string? previous, bool remember, CancellationToken ct)
    {
        var connection = await db.OpenAsync(ct);
        await using var tx = await connection.BeginTransactionAsync(ct);
        await RevokeAsync(connection, tx, previous, ct);
        var session = await SaveSessionAsync(connection, tx, id, remember, ct);
        await tx.CommitAsync(ct);
        return session;
    }

    public Task LogoutAsync(string? previous, CancellationToken ct) => RevokeCurrentAsync(previous,ct);
    private async Task RevokeCurrentAsync(string? previous, CancellationToken ct) =>
        await RevokeAsync(await db.OpenAsync(ct), null, previous, ct);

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

}
