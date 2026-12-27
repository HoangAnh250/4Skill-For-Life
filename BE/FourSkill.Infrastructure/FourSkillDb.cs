using Microsoft.Extensions.Configuration;
using System.Data;
using Microsoft.EntityFrameworkCore;
using Npgsql;

using FourSkill.Application;
namespace FourSkill.Infrastructure;



internal sealed class FourSkillDb(DbContextOptions<FourSkillDb> options) : DbContext(options);

internal static class Sql
{
    public static NpgsqlCommand Command(this NpgsqlConnection connection, string statement,
        params (string Name, object Value)[] args)
    {
        var command = new NpgsqlCommand(statement, connection);
        foreach (var (name, value) in args)
            command.Parameters.AddWithValue(name, value);
        return command;
    }

    public static async Task<NpgsqlConnection> OpenAsync(this FourSkillDb db, CancellationToken ct)
    {
        await db.Database.OpenConnectionAsync(ct);
        return (NpgsqlConnection)db.Database.GetDbConnection();
    }

    public static async Task<string?> ReadJsonAsync(this FourSkillDb db, string statement,
        CancellationToken ct, params (string Name, object Value)[] args)
    {
        var connection = await db.OpenAsync(ct);
        await using var cmd = connection.Command(statement, args);
        return (await cmd.ExecuteScalarAsync(ct)) as string;
    }
}

public static class SchemaMigrator
{
    public static async Task ApplyAsync(string connectionString, CancellationToken ct)
    {
        await using var connection = new NpgsqlConnection(connectionString);
        await connection.OpenAsync(ct);
        await using var acquire = connection.Command("SELECT pg_advisory_lock(44002)");
        await acquire.ExecuteNonQueryAsync(ct);
        await using var history = connection.Command("""
            CREATE TABLE IF NOT EXISTS public.fourskill_schema_history (
                filename text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now()
            )
            """);
        await history.ExecuteNonQueryAsync(ct);
        var directory = Path.Combine(AppContext.BaseDirectory, "database");
        var files = Directory.GetFiles(directory, "*.sql").Order(StringComparer.Ordinal).ToArray();
        if (files.Length == 0) throw new InvalidOperationException("No SQL migrations found.");
        foreach (var file in files)
        {
            var name = Path.GetFileName(file);
            await using var lookup = connection.Command(
                "SELECT 1 FROM public.fourskill_schema_history WHERE filename=@name", ("name", name));
            if (await lookup.ExecuteScalarAsync(ct) is not null) continue;
            var script = await File.ReadAllTextAsync(file, ct);
            var begin = script.IndexOf("BEGIN;", StringComparison.Ordinal);
            var commit = script.LastIndexOf("COMMIT;", StringComparison.Ordinal);
            if (begin < 0 || commit <= begin || script[(commit + 7)..].Trim().Length > 0)
                throw new InvalidOperationException($"Expected outer BEGIN and COMMIT in {name}.");
            await using var tx = await connection.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
            await using var apply = new NpgsqlCommand(script[(begin + 6)..commit], connection, tx);
            await apply.ExecuteNonQueryAsync(ct);
            await using var mark = new NpgsqlCommand(
                "INSERT INTO public.fourskill_schema_history(filename) VALUES (@name)", connection, tx);
            mark.Parameters.AddWithValue("name", name);
            await mark.ExecuteNonQueryAsync(ct);
            await tx.CommitAsync(ct);
            Console.WriteLine($"Applied migration {name}");
        }
    }
}
