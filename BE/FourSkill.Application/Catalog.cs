namespace FourSkill.Application;

public enum CatalogRead { Courses, Outline, Lesson, Practice, Decks, CardBatch, Preferences, Dashboard }
public interface IReadiness { Task<bool> ReadyAsync(CancellationToken ct); }
public record Layout(string Widget, bool? Visible);
public record Preferences(Layout[] Widgets, string Sidebar, bool? Autoplay, bool? AutoNext, string DayView, decimal? SplitPercent)
{
    static readonly string[] Codes = ["W01","W02","W03","W04","W05","W06","W07","W08","W09","W11","W13","W15","W16","W17","W18","W19","W20"];
    public static Preferences Default => new(Codes.Select(id => new Layout(id,
        id is "W05" or "W04" or "W08" or "W03" or "W16")).ToArray(), "left", false, false, "grid", 50);

    public void Validate()
    {
        if (Widgets is not { Length: 17 } || Widgets.Any(w => w?.Visible is null)
            || !Codes.ToHashSet().SetEquals(Widgets.Select(w => w.Widget)))
            throw Failure.Invalid("widgets");
        if (Sidebar is not ("left" or "right") || DayView is not ("grid" or "list" or "timeline")
            || SplitPercent is null or < 0 or > 100 || Autoplay is null || AutoNext is null)
            throw Failure.Invalid("preferences");
    }
}

public interface ICatalogStore
{
    Task<string?> SavePreferencesAsync(Guid user, Preferences input, CancellationToken ct);
    Task<string?> ReadJsonAsync(CatalogRead read, CancellationToken ct, params (string Name, object Value)[] args);
}

public sealed class Catalog(ICatalogStore store)
{
    public Task<string?> SavePreferencesAsync(Guid user, Preferences input, CancellationToken ct)
    {
        input.Validate();
        return store.SavePreferencesAsync(user, input, ct);
    }

    public Task<string?> ReadJsonAsync(CatalogRead read, CancellationToken ct, params (string Name, object Value)[] args)
    {
        if (!args.Any(x => x.Name == "user" && x.Value is Guid user && user != Guid.Empty))
            throw new Failure(401,"SESSION_REQUIRED","Bạn cần đăng nhập.");
        return store.ReadJsonAsync(read,ct,args);
    }
}
