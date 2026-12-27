using System.Text.Json;
using FourSkill.Application;

namespace FourSkill.Api;

internal static class AuthoringEndpoints
{
    public static void Map(RouteGroupBuilder api)
    {
        api.MapPost("/courses/{courseId:guid}/imports",async(HttpContext ctx,Guid courseId,Imports imports,ImportInput input,CancellationToken ct)=>
            Results.Content(await imports.Preview(ApiProblem.User(ctx),courseId,input,ct),"application/json",System.Text.Encoding.UTF8,201)).WithName("previewImport");
        api.MapGet("/imports/{id:guid}",async(HttpContext ctx,Guid id,IImportStore store,CancellationToken ct)=>
            ApiProblem.Json(await store.Get(ApiProblem.User(ctx),id,ct))).WithName("getPreview");
        api.MapPost("/imports/{id:guid}/commit",async(HttpContext ctx,Guid id,Imports imports,ImportCommit input,CancellationToken ct)=>
            Results.Content(await imports.Commit(ApiProblem.User(ctx),id,input,ct),"application/json",System.Text.Encoding.UTF8,201)).WithName("commitImport");

        const string course = "/courses/{courseId:guid}";
        Route("POST","/courses", Edit.CreateCourse);
        Route("PUT",course, Edit.EditCourse);
        Route("PUT",course+"/visibility", Edit.SetVisibility);
        Route("PUT",course+"/flags", Edit.SetFlags);
        Route("GET",course+"/grants", Edit.ListGrants);
        Route("PUT",course+"/grants", Edit.SetGrant);
        Route("DELETE",course+"/grants/{userId:guid}",Edit.RevokeGrant);
        Route("PUT",course+"/order",Edit.MoveItem);
        Route("POST",course+"/copies", Edit.DuplicateCourse);
        Route("POST",course+"/chapters",Edit.CreateChapter);
        Route("PUT","/chapters/{id:guid}",Edit.EditChapter);
        Route("POST","/chapters/{id:guid}/lessons",Edit.CreateLesson);
        Route("PUT","/lessons/{id:guid}",Edit.EditLesson);
        Route("POST","/lessons/{id:guid}/activities",Edit.CreateActivity);
        Route("PUT","/activities/{id:guid}",Edit.EditActivity);
        Route("GET",course+"/library",Edit.BrowseLibrary);
        Route("POST",course+"/folders",Edit.CreateFolder);
        Route("PUT","/folders/{id:guid}",Edit.EditFolder);
        Route("PUT","/assets/{id:guid}",Edit.EditAsset);
        Route("DELETE",course,Edit.DeleteCourse);
        Route("DELETE","/chapters/{id:guid}",Edit.DeleteChapter);
        Route("DELETE","/lessons/{id:guid}",Edit.DeleteLesson);
        Route("DELETE","/activities/{id:guid}",Edit.DeleteActivity);
        Route("DELETE","/folders/{id:guid}",Edit.DeleteFolder);
        Route("DELETE","/assets/{id:guid}",Edit.DeleteAsset);
        Route("GET","/me/trash",Edit.ListTrash);
        Route("POST","/me/trash/{id:guid}/restore",Edit.RestoreItem);
        Route("GET","/me/storage",Edit.GetUsage);

        void Route(string verb,string pattern,Edit operation)
        {
            api.MapMethods(pattern,[verb],async (HttpContext ctx, Authoring service,CancellationToken ct)=>
            {
                var req=ctx.Request;
                var id=Guid.Parse((req.RouteValues["courseId"] ?? req.RouteValues["id"])?.ToString() ?? Guid.Empty.ToString());
                Guid? other=req.RouteValues["userId"] is string user ? Guid.Parse(user) : null;
                JsonElement input;
                if (operation==Edit.BrowseLibrary)
                {
                    input=JsonSerializer.SerializeToElement(new {folderId=req.Query["folderId"].ToString(),q=req.Query["q"].ToString()});
                }
                else if (verb=="PUT" || verb=="POST" && operation is not (Edit.RestoreItem or Edit.DuplicateCourse))
                {
                    if(!req.HasJsonContentType()) throw Failure.Invalid("body");
                    input=await req.ReadFromJsonAsync<JsonElement>(ct);
                    if(input.ValueKind!=JsonValueKind.Object) throw Failure.Invalid("body");
                }
                else input=JsonSerializer.SerializeToElement(new {});
                var output=await service.ExecuteAsync(new Command(ApiProblem.User(ctx),operation,id,input,other),ct);
                return output==null ? Results.NoContent() :
                    Results.Content(output,"application/json",System.Text.Encoding.UTF8,verb=="POST"?201:200);
            }).WithName(JsonNamingPolicy.CamelCase.ConvertName(operation.ToString()));
        }
    }
}
