using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using FourSkill.Application;
namespace FourSkill.Infrastructure;

public static class Registration
{
    public static void AddInfrastructure(this IServiceCollection services, string connectionString)
    {
        services.AddDbContext<FourSkillDb>(options => options.UseNpgsql(connectionString));
        services.AddScoped<IAccountStore, AccountStore>();
        services.AddScoped<IAuthoringStore, AuthoringStore>();
        services.AddScoped<Authoring>();
        services.AddHttpClient("playlist", c=> c.Timeout=TimeSpan.FromSeconds(12));
        services.AddScoped<Imports>();
        services.AddScoped<IImportReader,ImportReader>();
        services.AddScoped<IImportStore,ImportStore>();
        services.AddScoped<IFileStore, FileStore>();
        services.AddSingleton<IObjects>(sp =>
        {
            var host = sp.GetRequiredService<Microsoft.Extensions.Hosting.IHostEnvironment>();
            var config = sp.GetRequiredService<Microsoft.Extensions.Configuration.IConfiguration>();
            if(host.EnvironmentName=="Development" && string.IsNullOrEmpty(config["R2:AccountId"]))
                return new LocalStorage(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "FourSkill","development-storage"));
            return new R2Storage(config);
        });
        services.AddScoped<ICatalogStore, CatalogStore>();
        services.AddScoped<IReadiness, CatalogStore>();
    }
}

internal sealed class CatalogStore(FourSkillDb db) : ICatalogStore, IReadiness
{
    public Task<string?> SavePreferencesAsync(Guid user, Preferences input, CancellationToken ct) =>
        db.ReadJsonAsync("UPDATE learning.users SET preferences = @prefs::jsonb WHERE id=@user RETURNING preferences::text",
            ct, ("user", user), ("prefs", System.Text.Json.JsonSerializer.Serialize(input, System.Text.Json.JsonSerializerOptions.Web)));

    public Task<bool> ReadyAsync(CancellationToken ct) => db.Database.CanConnectAsync(ct);
    public Task<string?> ReadJsonAsync(CatalogRead read, CancellationToken ct, params (string Name, object Value)[] args) =>
        db.ReadJsonAsync(read switch
        {
            CatalogRead.Preferences => "SELECT NULLIF(preferences,'{}'::jsonb)::text FROM learning.users WHERE id=@user",
            CatalogRead.Dashboard => """
                SELECT jsonb_build_array(
                    jsonb_build_object('widget','W05','items',coalesce((
                        SELECT jsonb_agg(jsonb_build_object('title',title,'target','course','targetId',id))
                        FROM (SELECT c.id,c.title FROM learning.courses c
                              JOIN learning.course_access a ON a.course_id=c.id
                              WHERE a.user_id=@user AND c.trash_id IS NULL AND c.purged_at IS NULL
                              ORDER BY c.created_at DESC LIMIT 5) recent
                    ),'[]'::jsonb)),
                    jsonb_build_object('widget','W08','items',jsonb_build_array(
                        jsonb_build_object('title','Thẻ cần ôn','value',(
                            SELECT count(*) FROM learning.reviews
                            WHERE user_id=@user AND card_id IS NOT NULL AND due_at<=now()
                        ))
                    ))
                )::text
                """,
            CatalogRead.Courses => CatalogSql.Courses,
            CatalogRead.Outline => CatalogSql.Outline,
            CatalogRead.Lesson => CatalogSql.Lesson,
            CatalogRead.Practice => CatalogSql.Practice,
            CatalogRead.Decks => CatalogSql.Decks,
            CatalogRead.CardBatch => CatalogSql.CardBatch,
            _ => throw new ArgumentOutOfRangeException(nameof(read))
        },ct,args);
}
