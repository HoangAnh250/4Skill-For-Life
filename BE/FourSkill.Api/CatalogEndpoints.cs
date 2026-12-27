using FourSkill.Application;
using Microsoft.AspNetCore.Mvc;

namespace FourSkill.Api;

internal sealed class CourseFilter
{
    [FromQuery(Name = "tab")] public string? Tab { get; init; }
    [FromQuery(Name = "q")] public string? Query { get; init; }
    [FromQuery] public string? Skill { get; init; }
    [FromQuery] public string? Certificate { get; init; }
    [FromQuery] public string? Category { get; init; }
    [FromQuery] public string? Level { get; init; }
    [FromQuery] public string? Tag { get; init; }
    [FromQuery] public int? TargetScore { get; init; }
}

internal static class CatalogEndpoints
{
    public static void Map(RouteGroupBuilder api)
    {
        api.MapGet("/me/preferences", async (HttpContext ctx, Catalog db, CancellationToken ct) =>
        {
            var json = await db.ReadJsonAsync(CatalogRead.Preferences, ct, ("user", ApiProblem.User(ctx)));
            return json is null ? Results.Ok(Preferences.Default) : ApiProblem.Json(json);
        }).WithName("getPreferences");

        api.MapPut("/me/preferences", async (HttpContext ctx, Catalog db, Preferences input, CancellationToken ct) =>
            ApiProblem.Json(await db.SavePreferencesAsync(ApiProblem.User(ctx), input, ct))).WithName("savePreferences");

        api.MapGet("/me/dashboard", async (HttpContext ctx, Catalog db, CancellationToken ct) =>
            ApiProblem.Json(await db.ReadJsonAsync(CatalogRead.Dashboard, ct,
                ("user", ApiProblem.User(ctx))))).WithName("getDashboard");

        api.MapGet("/courses", async (HttpContext ctx, Catalog db,
            [AsParameters] CourseFilter filter, CancellationToken ct) =>
        {
            var tab = filter.Tab ?? "all";
            if (tab is not ("all" or "owned" or "learning" or "completed" or "shared" or "public" or "favorite" or "archived"))
                throw Failure.Invalid("tab");
            if (filter.Skill is not null and not ("listening" or "reading" or "speaking" or "writing"))
                throw Failure.Invalid("skill");
            if (filter.TargetScore < 0) throw Failure.Invalid("targetScore");
            return ApiProblem.Json(await db.ReadJsonAsync(CatalogRead.Courses, ct,
                ("user", ApiProblem.User(ctx)), ("tab", tab), ("q", Query(filter.Query)),
                ("skill", Query(filter.Skill)), ("certificate", Query(filter.Certificate)),
                ("category", Query(filter.Category)), ("level", Query(filter.Level)),
                ("tag", Query(filter.Tag)), ("target", filter.TargetScore ?? -1)));
        }).WithName("listCourses");

        api.MapGet("/courses/{courseId:guid}", async (HttpContext ctx, Catalog db, Guid courseId, CancellationToken ct) =>
            ApiProblem.Json(await db.ReadJsonAsync(CatalogRead.Outline, ct,
                ("user", ApiProblem.User(ctx)), ("course", courseId)))).WithName("getOutline");

        api.MapGet("/lessons/{id:guid}", async (HttpContext ctx, Catalog db, Guid id, CancellationToken ct) =>
            ApiProblem.Json(await db.ReadJsonAsync(CatalogRead.Lesson, ct,
                ("user", ApiProblem.User(ctx)), ("lesson", id)))).WithName("getLesson");

        api.MapGet("/me/practice-activities", async (HttpContext ctx, Catalog db, string? source,
            Guid? courseId, string? q, CancellationToken ct) =>
        {
            if (source is not null and not ("examBank" or "course")) throw Failure.Invalid("source");
            return ApiProblem.Json(await db.ReadJsonAsync(CatalogRead.Practice, ct,
                ("user", ApiProblem.User(ctx)), ("source", source ?? ""),
                ("course", courseId ?? Guid.Empty), ("q", Query(q))));
        }).WithName("listPracticeActivities");

        api.MapGet("/me/decks", async (HttpContext ctx, Catalog db, Guid? courseId, string? q, CancellationToken ct) =>
            ApiProblem.Json(await db.ReadJsonAsync(CatalogRead.Decks, ct,
                ("user", ApiProblem.User(ctx)), ("course", courseId ?? Guid.Empty), ("q", Query(q))))).WithName("listDecks");

        api.MapGet("/cards", async (HttpContext ctx, Catalog db, string? activityIds, CancellationToken ct) =>
        {
            var parts = activityIds?.Split(',') ?? [];
            if (parts.Length is < 1 or > 50 || parts.Any(p => !Guid.TryParse(p, out _)))
                throw Failure.Invalid("activityIds");
            var ids = parts.Select(Guid.Parse).Distinct().ToArray();
            var json = await db.ReadJsonAsync(CatalogRead.CardBatch, ct,
                ("user", ApiProblem.User(ctx)), ("activities", ids));
            return json is null
                ? throw new Failure(403, "ACCESS_DENIED", "Bạn không có quyền xem một bộ thẻ trong danh sách.")
                : ApiProblem.Json(json);
        }).WithName("listCardsBatch");
    }

    private static string Query(string? value) => value?.Trim() switch
    {
        { Length: > 255 } => throw Failure.Invalid("query"),
        null => "",
        var valid => valid
    };
}

