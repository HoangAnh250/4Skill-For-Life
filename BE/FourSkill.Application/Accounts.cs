using System.Net.Mail;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Identity;
namespace FourSkill.Application;

public sealed record Login(string Identifier, string Password, bool? Remember);
public sealed record Register(string InviteCode, string Username, string Email, string Password, string FullName);
public sealed record Account(Guid Id, string Hash);

public sealed record Session(string Token, string? Profile);

public interface IAccountStore
{
    Task<Guid?> AuthenticateAsync(string? token, CancellationToken ct);
    Task<string?> ProfileAsync(Guid id, CancellationToken ct);
    Task<string> CreateAsync(string? previous, Account account, string code, string username, string email, string name, CancellationToken ct);
    Task<Account?> FindAsync(string identifier, CancellationToken ct);
    Task<string> RotateAsync(Guid id, string? previous, bool remember, CancellationToken ct);
    Task LogoutAsync(string? token, CancellationToken ct);
}

public sealed class Accounts(IAccountStore store, IPasswordHasher<Account> hasher)
{
    private static readonly Account Dummy = new(Guid.Empty, new PasswordHasher<Account>()
        .HashPassword(new Account(Guid.Empty, ""), Convert.ToHexString(RandomNumberGenerator.GetBytes(32))));

    public static byte[] Digest(string value) => SHA256.HashData(Encoding.UTF8.GetBytes(value));

    public Task<Guid?> AuthenticateAsync(string? token, CancellationToken ct) => store.AuthenticateAsync(token, ct);
    public Task<string?> ProfileAsync(Guid id, CancellationToken ct) => store.ProfileAsync(id, ct);
    public Task LogoutAsync(string? token, CancellationToken ct) => store.LogoutAsync(token, ct);

    public async Task<Session> RegisterAsync(string? previous, Register input, CancellationToken ct)
    {
        var code = CheckText(input.InviteCode, "inviteCode");
        var username = CheckText(input.Username, "username");
        if (username.Contains('@')) throw Failure.Invalid("username");
        var email = CheckText(input.Email, "email");
        if (!MailAddress.TryCreate(email, out var parsed) || parsed.Address != email)
            throw Failure.Invalid("email");
        var name = CheckText(input.FullName, "fullName");
        CheckPassword(input.Password, 12);
        var account = new Account(Guid.NewGuid(), "");
        var hash = hasher.HashPassword(account, input.Password);
        var session = await store.CreateAsync(previous, account with { Hash = hash }, code, username, email, name, ct);
        return new Session(session, await ProfileAsync(account.Id, ct));
    }

    public async Task<Session> LoginAsync(string? previous, Login input, CancellationToken ct)
    {
        var identifier = CheckText(input.Identifier, "identifier");
        if (input.Remember is null) throw Failure.Invalid("remember");
        CheckPassword(input.Password, 1);
        var account = await store.FindAsync(identifier, ct);
        var candidate = account ?? Dummy;
        if (hasher.VerifyHashedPassword(candidate, candidate.Hash, input.Password) == PasswordVerificationResult.Failed || account is null)
            throw new Failure(401, "INVALID_CREDENTIALS", "Thông tin đăng nhập không chính xác.");

        var session = await store.RotateAsync(account.Id, previous, input.Remember.Value, ct);
        return new Session(session, await ProfileAsync(account.Id, ct));
    }

    private static string CheckText(string? value, string field) =>
        value?.Trim() is { Length: > 0 and <= 255 } valid && !valid.Any(char.IsControl)
            ? valid : throw Failure.Invalid(field);
    private static void CheckPassword(string? value, int min)
    {
        if (value is null || value.Length < min || value.Length > 128) throw Failure.Invalid("password");
    }
    public static Failure UnavailableInvite() =>
        new(410, "INVITE_UNAVAILABLE", "Mã mời không còn hiệu lực.");
}
