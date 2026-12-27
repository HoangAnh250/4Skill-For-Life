using Microsoft.Extensions.Configuration;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

using FourSkill.Application;
namespace FourSkill.Infrastructure;



public static class DevelopmentSeed
{
    private static readonly Guid Owner = Guid.Parse("e0000000-0000-4000-8000-000000000001");
    private static readonly Guid Course = Guid.Parse("e0000000-0000-4000-8000-000000000100");
    private static readonly Guid Private = Guid.Parse("e0000000-0000-4000-8000-000000000200");

    public static async Task RunAsync(string connectionString, IConfiguration config, CancellationToken ct)
    {
        var password = config["DevelopmentSeed:OwnerPassword"];
        var inviteCode = config["DevelopmentSeed:InviteCode"];
        if (password is null || password.Length is < 12 or > 128 ||
            inviteCode is null || inviteCode.Length is < 12 or > 255 || inviteCode.Trim() != inviteCode)
            throw new InvalidOperationException("Set DevelopmentSeed:OwnerPassword and DevelopmentSeed:InviteCode.");
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddDataProtection().SetApplicationName("4Skill For Life");
        using var provider = services.BuildServiceProvider();
        var protector = provider.GetRequiredService<IDataProtectionProvider>().CreateProtector("learning.invites");
        var account = new Account(Owner, "");
        var hash = new PasswordHasher<Account>().HashPassword(account, password);

        await using var connection = new NpgsqlConnection(connectionString);
        await connection.OpenAsync(ct);
        await using var tx = await connection.BeginTransactionAsync(ct);
        await using var cmd = connection.Command("""
            INSERT INTO learning.users(id,username,email,full_name,password_hash,role)
            VALUES(@owner,'demo-owner','demo-owner@example.test','Chủ khóa mẫu',@hash,'admin')
            ON CONFLICT(id) DO NOTHING;
            INSERT INTO learning.invites(admin_id,code_digest,encrypted_code,max_uses,expires_at)
            VALUES(@owner,@digest,@sealed,20,now()+interval '7 days') ON CONFLICT(code_digest) DO NOTHING;

            INSERT INTO learning.courses(id,owner_id,title,category,template,visibility,skills,certificates,target_score)
            VALUES(@course,@owner,'TOEIC · Khóa học mẫu','TOEIC','examPreparation','public',ARRAY['listening','reading'],ARRAY['TOEIC'],750),
                  (@private,@owner,'Khóa riêng để thử phân quyền','TOEIC','standard','private',ARRAY['reading'],ARRAY['TOEIC'],750)
            ON CONFLICT(id) DO NOTHING;
            INSERT INTO learning.chapters(id,course_id,title,ordinal) VALUES
              ('e0000000-0000-4000-8000-000000000101',@course,'Part 1',0),
              ('e0000000-0000-4000-8000-000000000201',@private,'Bản riêng',0)
            ON CONFLICT(id) DO NOTHING;
            INSERT INTO learning.lessons(id,course_id,chapter_id,title,ordinal,status,allow_manual) VALUES
              ('e0000000-0000-4000-8000-000000000102',@course,'e0000000-0000-4000-8000-000000000101','Day 01 · Bài nghe mẫu',0,'published',true),
              ('e0000000-0000-4000-8000-000000000105',@course,'e0000000-0000-4000-8000-000000000101','Bài đang soạn',1,'unpublished',false),
              ('e0000000-0000-4000-8000-000000000202',@private,'e0000000-0000-4000-8000-000000000201','Bài riêng',0,'published',false)
            ON CONFLICT(id) DO NOTHING;
            INSERT INTO learning.activities(id,course_id,lesson_id,title,kind,ordinal,estimated_seconds,body) VALUES
              ('e0000000-0000-4000-8000-000000000103',@course,'e0000000-0000-4000-8000-000000000102','Mini Test mẫu','ACT14',0,600,'Danh mục bài thi mẫu. Nộp bài thuộc sprint sau.'),
              ('e0000000-0000-4000-8000-000000000104',@course,'e0000000-0000-4000-8000-000000000102','Office vocabulary','ACT08',1,180,null),
              ('e0000000-0000-4000-8000-000000000203',@private,'e0000000-0000-4000-8000-000000000202','Bộ thẻ riêng','ACT08',0,180,null)
            ON CONFLICT(id) DO NOTHING;
            INSERT INTO learning.resources(id,course_id,activity_id,ordinal,title,kind,external_url)
            VALUES('e0000000-0000-4000-8000-000000000115',@course,'e0000000-0000-4000-8000-000000000103',0,
              'Tài liệu liên kết mẫu','external','https://example.org/')
            ON CONFLICT(id) DO NOTHING;
            INSERT INTO learning.decks(activity_id,title) VALUES
              ('e0000000-0000-4000-8000-000000000104','Office vocabulary'),
              ('e0000000-0000-4000-8000-000000000203','Bộ thẻ riêng') ON CONFLICT DO NOTHING;
            INSERT INTO learning.cards(id,course_id,deck_id,ordinal,front,back,example) VALUES
              ('e0000000-0000-4000-8000-000000000110',@course,'e0000000-0000-4000-8000-000000000104',0,
              'deadline','hạn chót','We met the deadline.'),
              ('e0000000-0000-4000-8000-000000000111',@course,'e0000000-0000-4000-8000-000000000104',1,
              'agenda','chương trình họp','Please send the agenda.')
            ON CONFLICT(id) DO NOTHING;
            """, ("owner", Owner), ("course", Course), ("private", Private), ("hash", hash),
            ("digest", Accounts.Digest(inviteCode)), ("sealed", protector.Protect(System.Text.Encoding.UTF8.GetBytes(inviteCode))));
        cmd.Transaction = tx;
        await cmd.ExecuteNonQueryAsync(ct);
        await tx.CommitAsync(ct);
        Console.WriteLine("Development seed ready. Owner demo-owner and invite from DevelopmentSeed settings.");
    }
}
