# 4Skill For Life · Sơ đồ quan hệ

Đọc theo từng nhóm chức năng. Một số bảng xuất hiện lại để thể hiện liên kết giữa các nhóm. FK ghép, điều kiện null và các chỉ mục nằm trong [DDL](001_learning.sql).

## Tài khoản và khóa học

```mermaid
erDiagram
    users ||--o{ skill_scores : has
    users ||--o{ auth_tokens : owns
    users ||--o{ invites : issues
    invites ||--o{ invite_uses : redeemed
    users ||--o| invite_uses : registers
    users ||--o{ inspections : admin_or_subject
    users ||--o{ courses : owns
    users ||--o{ course_grants : receives
    courses ||--o{ course_grants : grants
    users ||--o{ course_members : learns
    courses ||--o{ course_members : tracks
    courses ||--o{ chapters : contains
    chapters ||--o{ lessons : contains
    lessons ||--o{ activities : contains
    activities ||--o{ resources : presents
```

## Học liệu và thùng rác

```mermaid
erDiagram
    users ||--o{ uploads : reserves
    users ||--o{ assets : uploads
    courses |o--o{ assets : scopes
    courses ||--o{ folders : owns
    folders |o--o{ folders : parent
    folders |o--o{ assets : locates
    uploads |o--o| assets : completes
    blobs ||--o{ assets : stores
    assets |o--o{ resources : supplies
    assets |o--o{ imports : source
    lessons ||--o{ imports : destination
    users ||--o{ trash : owns
    trash |o--o| courses : hides
    trash |o--o| chapters : hides
    trash |o--o| lessons : hides
    trash |o--o| activities : hides
    trash |o--o| folders : hides
    trash |o--o| assets : hides
    trash |o--o| cards : hides
    trash |o--o| marks : hides
```

## Lượt học và luyện đề

```mermaid
erDiagram
    course_members ||--o{ runs : starts
    runs ||--o{ lesson_progress : contains
    lessons ||--o{ lesson_progress : tracked
    runs ||--o{ run_activities : contains
    activities ||--o{ run_activities : tracked
    run_activities ||--o{ study_events : records
    run_activities ||--o{ resource_progress : resumes
    resources ||--o{ resource_progress : tracked
    users ||--o{ marks : owns
    lessons ||--o{ marks : annotated
    activities ||--o{ papers : revisions
    papers ||--o{ questions : contains
    questions ||--o| answer_keys : graded_by
    questions ||--o{ question_resources : uses
    resources ||--o{ question_resources : linked
    papers ||--o{ attempts : freezes
    run_activities ||--o{ attempts : starts
    attempts ||--o{ answers : captures
    questions ||--o{ answers : receives
    assets |o--o{ answers : submission
```

## Flashcard và lịch học

```mermaid
erDiagram
    activities ||--o| decks : ACT08
    decks |o--o{ cards : contains
    users |o--o{ cards : personal_owner
    courses ||--o{ cards : scopes
    users ||--o{ reviews : schedules
    cards |o--o{ reviews : target
    lessons |o--o{ reviews : target
    questions |o--o{ reviews : target
    reviews ||--o{ ratings : history
    course_members ||--o| plans : configures
    users ||--o{ roadmaps : owns
    roadmaps ||--o{ roadmap_steps : orders
    lessons ||--o{ roadmap_steps : selected
```

Một thẻ thuộc một bộ hoặc một người. Mỗi dòng reviews chỉ trỏ tới một đích. course_members duy trì lịch sử kể cả khi course_grants bị thu hồi.
