-- 4Skill For Life | PostgreSQL 15+ | baseline for an empty database
BEGIN;
CREATE SCHEMA learning;
SET LOCAL search_path = learning, pg_catalog;

CREATE DOMAIN percent_value AS numeric(5,2) CHECK (VALUE BETWEEN 0 AND 100);
CREATE DOMAIN title_text AS text CHECK (length(btrim(VALUE)) BETWEEN 1 AND 255);

-- Auth: custom ASP.NET Identity store with UUID keys.
CREATE TABLE users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    username title_text NOT NULL,
    email title_text NOT NULL,
    password_hash text NOT NULL,
    security_stamp uuid NOT NULL DEFAULT gen_random_uuid(),
    role text NOT NULL DEFAULT 'user' CHECK (role IN ('admin','user')),
    full_name title_text NOT NULL,
    birth_date date,
    level text,
    timezone text NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
    onboarding text NOT NULL DEFAULT 'pending' CHECK (onboarding IN ('pending','skipped','done')),
    goals jsonb NOT NULL DEFAULT '{}', -- goals, dailyMinutes, dailyWords, weekdays, weak, priority
    preferences jsonb NOT NULL DEFAULT '{}',
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_name ON users(lower(btrim(username)));
CREATE UNIQUE INDEX users_email ON users(lower(btrim(email)));
CREATE TABLE skill_scores (
    user_id uuid REFERENCES users,
    skill text CHECK (skill IN ('listening','reading','speaking','writing')),
    current_score integer CHECK (current_score >= 0),
    target_score integer CHECK (target_score >= 0),
    PRIMARY KEY(user_id,skill)
);
CREATE TABLE invites (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id uuid NOT NULL REFERENCES users,
    code_digest bytea UNIQUE NOT NULL,
    encrypted_code bytea NOT NULL,
    max_uses integer NOT NULL CHECK (max_uses > 0),
    expires_at timestamptz,
    disabled_at timestamptz
);
CREATE TABLE invite_uses (
    user_id uuid PRIMARY KEY REFERENCES users,
    invite_id uuid NOT NULL REFERENCES invites,
    used_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX invite_history ON invite_uses(invite_id);
CREATE TABLE auth_tokens (
    digest bytea PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users,
    purpose text NOT NULL CHECK (purpose IN ('session','reset')),
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz
);
CREATE INDEX auth_by_user ON auth_tokens(user_id);
CREATE TABLE inspections (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id uuid NOT NULL REFERENCES users,
    subject_id uuid NOT NULL REFERENCES users,
    resource_kind text NOT NULL,
    resource_id uuid NOT NULL,
    ticket title_text NOT NULL,
    reason text NOT NULL CHECK (btrim(reason) <> ''),
    opened_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL CHECK (expires_at > opened_at)
);

-- A trash entry represents a single deletion root. Descendants inherit visibility.
CREATE TABLE trash (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES users,
    actor_id uuid NOT NULL REFERENCES users,
    kind text NOT NULL CHECK (kind IN ('course','chapter','lesson','activity','folder','asset','mark','card')),
    target_id uuid NOT NULL,
    name text NOT NULL,
    deleted_at timestamptz NOT NULL DEFAULT now(),
    restore_until timestamptz GENERATED ALWAYS AS
        (((deleted_at AT TIME ZONE 'UTC') + interval '15 days') AT TIME ZONE 'UTC') STORED,
    UNIQUE(kind,target_id)
);
CREATE INDEX trash_owner ON trash(owner_id,deleted_at DESC);
CREATE INDEX trash_expiry ON trash(restore_until);
CREATE TABLE courses (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES users,
    title title_text NOT NULL,
    category title_text NOT NULL,
    template text NOT NULL DEFAULT 'standard' CHECK (template IN
        ('standard','dayBased','skillBased','practice','examPreparation','vocabulary','custom')),
    visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared','public')),
    level text,
    target_score integer CHECK (target_score >= 0),
    skills text[] NOT NULL DEFAULT '{}',
    certificates text[] NOT NULL DEFAULT '{}',
    categories text[] NOT NULL DEFAULT '{}',
    tags text[] NOT NULL DEFAULT '{}',
    details jsonb NOT NULL DEFAULT '{}', -- summary, description, instructor, entryScore, estimatedDays
    created_at timestamptz NOT NULL DEFAULT now(),
    trash_id uuid UNIQUE REFERENCES trash,
    purged_at timestamptz
);
CREATE INDEX courses_owner ON courses(owner_id);
CREATE INDEX courses_tags ON courses USING gin(tags);
CREATE INDEX courses_skills ON courses USING gin(skills);
CREATE TABLE course_grants (
    course_id uuid REFERENCES courses,
    user_id uuid REFERENCES users,
    can_edit boolean NOT NULL DEFAULT false,
    can_contribute boolean NOT NULL DEFAULT false,
    can_download boolean NOT NULL DEFAULT false,
    can_duplicate boolean NOT NULL DEFAULT false,
    PRIMARY KEY(course_id,user_id)
);
CREATE INDEX shared_with_me ON course_grants(user_id,course_id);
CREATE TABLE course_members (
    user_id uuid REFERENCES users,
    course_id uuid REFERENCES courses,
    favorite boolean NOT NULL DEFAULT false,
    archived boolean NOT NULL DEFAULT false,
    first_completed_at timestamptz,
    last_opened_at timestamptz,
    PRIMARY KEY(user_id,course_id)
);
CREATE TABLE chapters (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id uuid NOT NULL REFERENCES courses,
    title title_text NOT NULL,
    ordinal integer NOT NULL CHECK (ordinal >= 0),
    trash_id uuid UNIQUE REFERENCES trash,
    purged_at timestamptz,
    UNIQUE(course_id,id),
    UNIQUE(course_id,ordinal) DEFERRABLE INITIALLY DEFERRED
);
CREATE TABLE lessons (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id uuid NOT NULL,
    chapter_id uuid NOT NULL,
    title title_text NOT NULL,
    ordinal integer NOT NULL CHECK (ordinal >= 0),
    day_number integer CHECK (day_number > 0),
    status text NOT NULL DEFAULT 'unpublished' CHECK (status IN ('published','unpublished')),
    allow_manual boolean NOT NULL DEFAULT false,
    trash_id uuid UNIQUE REFERENCES trash,
    purged_at timestamptz,
    FOREIGN KEY(course_id,chapter_id) REFERENCES chapters(course_id,id),
    UNIQUE(course_id,id),
    UNIQUE(chapter_id,ordinal) DEFERRABLE INITIALLY DEFERRED
);
CREATE TABLE activities (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id uuid NOT NULL,
    lesson_id uuid NOT NULL,
    title title_text NOT NULL,
    kind text NOT NULL CHECK (kind ~ '^ACT(0[1-9]|1[0-7])$'),
    ordinal integer NOT NULL CHECK (ordinal >= 0),
    required boolean NOT NULL DEFAULT true,
    estimated_seconds integer NOT NULL DEFAULT 0 CHECK (estimated_seconds >= 0),
    body text,
    cues jsonb NOT NULL DEFAULT '[]',
    min_watch percent_value,
    min_score percent_value,
    trash_id uuid UNIQUE REFERENCES trash,
    purged_at timestamptz,
    FOREIGN KEY(course_id,lesson_id) REFERENCES lessons(course_id,id),
    UNIQUE(course_id,id),
    UNIQUE(lesson_id,ordinal) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX activity_catalog ON activities(course_id,kind,lesson_id)
    WHERE trash_id IS NULL AND purged_at IS NULL;

-- File bytes live outside PostgreSQL.
CREATE TABLE folders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id uuid NOT NULL REFERENCES courses,
    parent_id uuid,
    name title_text NOT NULL,
    trash_id uuid UNIQUE REFERENCES trash,
    UNIQUE(course_id,id),
    FOREIGN KEY(course_id,parent_id) REFERENCES folders(course_id,id),
    CHECK (parent_id IS DISTINCT FROM id)
);
CREATE UNIQUE INDEX folder_path ON folders(course_id,parent_id,lower(name))
    NULLS NOT DISTINCT WHERE trash_id IS NULL;
CREATE TABLE blobs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider text NOT NULL CHECK (provider IN ('drive','r2')),
    object_key text NOT NULL,
    bytes bigint NOT NULL CHECK (bytes > 0),
    mime_type text NOT NULL,
    UNIQUE(provider,object_key)
);
CREATE TABLE assets (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    blob_id uuid NOT NULL REFERENCES blobs,
    uploader_id uuid NOT NULL REFERENCES users,
    course_id uuid REFERENCES courses,
    folder_id uuid,
    purpose text NOT NULL CHECK (purpose IN ('course','avatar','recording','submission')),
    original_name title_text NOT NULL,
    display_name title_text NOT NULL,
    relative_path text NOT NULL,
    trash_id uuid UNIQUE REFERENCES trash,
    CHECK ((purpose='course') = (course_id IS NOT NULL)),
    CHECK (folder_id IS NULL OR course_id IS NOT NULL),
    FOREIGN KEY(course_id,folder_id) REFERENCES folders(course_id,id),
    UNIQUE(course_id,id),
    UNIQUE(uploader_id,id)
);
CREATE INDEX assets_folder ON assets(course_id,folder_id);
CREATE INDEX assets_blob ON assets(blob_id);
ALTER TABLE users ADD COLUMN avatar_id uuid,
    ADD FOREIGN KEY(id,avatar_id) REFERENCES assets(uploader_id,id);
ALTER TABLE courses ADD COLUMN cover_id uuid,
    ADD FOREIGN KEY(id,cover_id) REFERENCES assets(course_id,id);
CREATE TABLE uploads (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    uploader_id uuid NOT NULL REFERENCES users,
    course_id uuid REFERENCES courses,
    folder_id uuid,
    purpose text NOT NULL CHECK (purpose IN ('course','avatar','recording','submission')),
    object_key text UNIQUE NOT NULL,
    bytes bigint NOT NULL CHECK (bytes BETWEEN 1 AND 1000000000),
    mime_type text NOT NULL,
    original_name title_text NOT NULL,
    display_name title_text NOT NULL,
    relative_path text NOT NULL,
    expires_at timestamptz NOT NULL,
    asset_id uuid UNIQUE,
    CHECK ((purpose='course') = (course_id IS NOT NULL)),
    CHECK (folder_id IS NULL OR course_id IS NOT NULL),
    FOREIGN KEY(course_id,folder_id) REFERENCES folders(course_id,id),
    FOREIGN KEY(uploader_id,asset_id) REFERENCES assets(uploader_id,id)
);
CREATE INDEX pending_uploads ON uploads(expires_at,uploader_id) WHERE asset_id IS NULL;
CREATE TABLE resources (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id uuid NOT NULL,
    activity_id uuid NOT NULL,
    ordinal integer NOT NULL CHECK (ordinal >= 0),
    question_only boolean NOT NULL DEFAULT false,
    title title_text NOT NULL,
    kind text NOT NULL CHECK (kind IN ('youtube','driveVideo','external','audio','pdf','image')),
    asset_id uuid,
    youtube_id text,
    external_url text CHECK (external_url LIKE 'https://%'),
    duration_seconds integer CHECK (duration_seconds >= 0),
    FOREIGN KEY(course_id,activity_id) REFERENCES activities(course_id,id),
    FOREIGN KEY(course_id,asset_id) REFERENCES assets(course_id,id),
    UNIQUE(activity_id,ordinal) DEFERRABLE INITIALLY DEFERRED,
    UNIQUE(activity_id,id),
    CHECK (num_nonnulls(asset_id,youtube_id,external_url)=1 AND
        CASE WHEN kind='youtube' THEN youtube_id IS NOT NULL
             WHEN kind IN ('external','driveVideo') THEN external_url IS NOT NULL
             ELSE asset_id IS NOT NULL END)
);
CREATE INDEX resources_asset ON resources(asset_id);
CREATE TABLE imports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id uuid NOT NULL REFERENCES users,
    course_id uuid NOT NULL,
    lesson_id uuid NOT NULL,
    kind text NOT NULL CHECK (kind IN ('csv','xlsx','youtubeList','playlist','pdf')),
    source_asset_id uuid,
    links text[] NOT NULL DEFAULT '{}',
    state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','ready','failed')),
    preview_rows jsonb NOT NULL DEFAULT '[]',
    error_message text,
    committed_at timestamptz,
    result_ids uuid[],
    FOREIGN KEY(course_id,lesson_id) REFERENCES lessons(course_id,id),
    FOREIGN KEY(course_id,source_asset_id) REFERENCES assets(course_id,id)
);

-- Personal learning history survives grant revocation.
CREATE TABLE runs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    course_id uuid NOT NULL,
    chapter_id uuid,
    lesson_id uuid,
    activity_id uuid,
    started_at timestamptz NOT NULL DEFAULT now(),
    closed_at timestamptz,
    final_summary jsonb,
    FOREIGN KEY(user_id,course_id) REFERENCES course_members,
    FOREIGN KEY(course_id,chapter_id) REFERENCES chapters(course_id,id),
    FOREIGN KEY(course_id,lesson_id) REFERENCES lessons(course_id,id),
    FOREIGN KEY(course_id,activity_id) REFERENCES activities(course_id,id),
    CHECK (num_nonnulls(chapter_id,lesson_id,activity_id)<=1),
    UNIQUE(id,user_id,course_id)
);
CREATE INDEX run_history ON runs(user_id,course_id,started_at DESC);
CREATE TABLE run_activities (
    run_id uuid NOT NULL,
    user_id uuid NOT NULL,
    course_id uuid NOT NULL,
    activity_id uuid NOT NULL,
    elapsed_seconds bigint NOT NULL DEFAULT 0 CHECK (elapsed_seconds >= 0),
    position_ms bigint CHECK (position_ms >= 0),
    page integer CHECK (page > 0),
    watched int8multirange NOT NULL DEFAULT '{}',
    completed_at timestamptz,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(run_id,activity_id),
    UNIQUE(run_id,activity_id,user_id,course_id),
    FOREIGN KEY(run_id,user_id,course_id) REFERENCES runs(id,user_id,course_id),
    FOREIGN KEY(course_id,activity_id) REFERENCES activities(course_id,id)
);
CREATE INDEX resume_activity ON run_activities(user_id,course_id,activity_id,updated_at DESC);
CREATE TABLE lesson_progress (
    run_id uuid,
    user_id uuid NOT NULL,
    course_id uuid NOT NULL,
    lesson_id uuid,
    manual boolean NOT NULL DEFAULT false,
    completed_at timestamptz,
    first_completed_at timestamptz,
    PRIMARY KEY(run_id,lesson_id),
    FOREIGN KEY(run_id,user_id,course_id) REFERENCES runs(id,user_id,course_id),
    FOREIGN KEY(course_id,lesson_id) REFERENCES lessons(course_id,id)
);
CREATE TABLE resource_progress (
    run_id uuid,
    activity_id uuid NOT NULL,
    resource_id uuid,
    position_ms bigint CHECK(position_ms >= 0),
    page integer CHECK(page > 0),
    watched int8multirange NOT NULL DEFAULT '{}',
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(run_id,resource_id),
    FOREIGN KEY(run_id,activity_id) REFERENCES run_activities,
    FOREIGN KEY(activity_id,resource_id) REFERENCES resources(activity_id,id)
);
CREATE TABLE study_events (
    event_id uuid PRIMARY KEY,
    run_id uuid NOT NULL,
    activity_id uuid NOT NULL,
    seconds integer NOT NULL CHECK(seconds BETWEEN 0 AND 120),
    action text NOT NULL CHECK(action IN ('save','complete','reopen')),
    received_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY(run_id,activity_id) REFERENCES run_activities
);
CREATE INDEX events_run_time ON study_events(run_id,received_at);
CREATE TABLE marks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users,
    lesson_id uuid NOT NULL REFERENCES lessons,
    activity_id uuid REFERENCES activities,
    resource_id uuid REFERENCES resources,
    kind text NOT NULL CHECK(kind IN ('note','bookmark','later','review','highlight','difficult')),
    start_ms bigint CHECK(start_ms >= 0),
    end_ms bigint CHECK(end_ms >= start_ms),
    page integer CHECK(page > 0),
    quote text,
    body text,
    labels text[] NOT NULL DEFAULT '{}',
    updated_at timestamptz NOT NULL DEFAULT now(),
    trash_id uuid UNIQUE REFERENCES trash,
    CHECK(resource_id IS NULL OR activity_id IS NOT NULL),
    FOREIGN KEY(activity_id,resource_id) REFERENCES resources(activity_id,id)
);
CREATE INDEX marks_by_lesson ON marks(user_id,lesson_id,updated_at DESC);

-- Never edit a paper version after issuing it. New edits create a new version.
CREATE TABLE papers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    activity_id uuid NOT NULL REFERENCES activities,
    revision integer NOT NULL CHECK(revision > 0),
    title title_text NOT NULL,
    duration_seconds integer CHECK(duration_seconds > 0),
    UNIQUE(activity_id,revision),
    UNIQUE(activity_id,id)
);
CREATE TABLE questions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    paper_id uuid NOT NULL REFERENCES papers,
    ordinal integer NOT NULL CHECK(ordinal >= 0),
    kind text NOT NULL CHECK(kind IN ('single','multiple','text','matching','ordering','speaking','writing','file')),
    part integer CHECK(part > 0),
    group_key text,
    prompt text NOT NULL,
    passages text[] NOT NULL DEFAULT '{}',
    options jsonb NOT NULL DEFAULT '[]',
    tags text[] NOT NULL DEFAULT '{}',
    prep_seconds integer CHECK(prep_seconds >= 0),
    response_seconds integer CHECK(response_seconds > 0),
    min_words integer CHECK(min_words >= 0),
    UNIQUE(paper_id,ordinal),
    UNIQUE(paper_id,id)
);
CREATE INDEX questions_tags ON questions USING gin(tags);
CREATE TABLE question_resources (
    question_id uuid REFERENCES questions,
    ordinal integer CHECK(ordinal >= 0),
    resource_id uuid NOT NULL REFERENCES resources,
    PRIMARY KEY(question_id,ordinal)
);
CREATE TABLE answer_keys (
    question_id uuid PRIMARY KEY REFERENCES questions,
    expected text[],
    explanation text
);
CREATE TABLE attempts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id uuid NOT NULL,
    activity_id uuid NOT NULL,
    user_id uuid NOT NULL,
    course_id uuid NOT NULL,
    paper_id uuid NOT NULL,
    started_at timestamptz NOT NULL DEFAULT now(),
    deadline timestamptz,
    state text NOT NULL DEFAULT 'active' CHECK(state IN ('active','submitted','expired')),
    submitted_at timestamptz,
    score_percent percent_value,
    draft_version bigint NOT NULL DEFAULT 0,
    FOREIGN KEY(run_id,activity_id,user_id,course_id) REFERENCES run_activities(run_id,activity_id,user_id,course_id),
    FOREIGN KEY(activity_id,paper_id) REFERENCES papers(activity_id,id),
    UNIQUE(id,paper_id,user_id),
    CHECK((state='active')=(submitted_at IS NULL)),
    CHECK(state <> 'active' OR score_percent IS NULL),
    CHECK(deadline IS NULL OR deadline >= started_at)
);
CREATE UNIQUE INDEX one_active_attempt ON attempts(run_id,activity_id) WHERE state='active';
CREATE INDEX exam_history ON attempts(user_id,started_at DESC);
CREATE INDEX deadline_queue ON attempts(deadline) WHERE state='active';
CREATE TABLE answers (
    attempt_id uuid,
    question_id uuid,
    user_id uuid NOT NULL,
    paper_id uuid NOT NULL,
    response_values text[] NOT NULL DEFAULT '{}',
    asset_id uuid,
    correct boolean,
    feedback text,
    PRIMARY KEY(attempt_id,question_id),
    FOREIGN KEY(attempt_id,paper_id,user_id) REFERENCES attempts(id,paper_id,user_id),
    FOREIGN KEY(paper_id,question_id) REFERENCES questions(paper_id,id),
    FOREIGN KEY(user_id,asset_id) REFERENCES assets(uploader_id,id)
);
-- ACT08 uses its activity id as the public deck id.
CREATE TABLE decks (
    activity_id uuid PRIMARY KEY REFERENCES activities,
    title title_text NOT NULL
);
CREATE TABLE cards (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id uuid NOT NULL REFERENCES courses,
    deck_id uuid REFERENCES decks,
    personal_owner_id uuid REFERENCES users,
    ordinal integer CHECK(ordinal >= 0),
    front text NOT NULL,
    back text NOT NULL,
    example text,
    audio_id uuid REFERENCES assets,
    image_id uuid REFERENCES assets,
    trash_id uuid UNIQUE REFERENCES trash,
    CHECK(num_nonnulls(deck_id,personal_owner_id)=1),
    FOREIGN KEY(course_id,deck_id) REFERENCES activities(course_id,id)
);
CREATE INDEX deck_cards ON cards(deck_id,ordinal);
CREATE UNIQUE INDEX deck_order ON cards(deck_id,ordinal) WHERE deck_id IS NOT NULL AND trash_id IS NULL;
CREATE INDEX my_cards ON cards(personal_owner_id,course_id) WHERE personal_owner_id IS NOT NULL;
CREATE TABLE reviews (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users,
    card_id uuid REFERENCES cards,
    lesson_id uuid REFERENCES lessons,
    question_id uuid REFERENCES questions,
    due_at timestamptz NOT NULL,
    scheduler_state jsonb NOT NULL DEFAULT '{}',
    CHECK(num_nonnulls(card_id,lesson_id,question_id)=1),
    UNIQUE(user_id,card_id),
    UNIQUE(user_id,lesson_id),
    UNIQUE(user_id,question_id),
    UNIQUE(id,user_id)
);
CREATE INDEX due_reviews ON reviews(user_id,due_at);
CREATE TABLE ratings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    review_id uuid NOT NULL REFERENCES reviews ON DELETE CASCADE,
    rating text NOT NULL CHECK(rating IN ('again','hard','good','easy')),
    rated_at timestamptz NOT NULL DEFAULT now(),
    next_due_at timestamptz NOT NULL
);
CREATE INDEX rating_history ON ratings(review_id,rated_at DESC);
CREATE TABLE plans (
    user_id uuid,
    course_id uuid,
    start_date date NOT NULL,
    lessons_per_day integer NOT NULL CHECK(lessons_per_day>0),
    weekdays smallint[] NOT NULL CHECK(cardinality(weekdays) BETWEEN 1 AND 7 AND weekdays <@ ARRAY[1,2,3,4,5,6,7]::smallint[]),
    local_time time NOT NULL,
    catch_up boolean NOT NULL DEFAULT false,
    PRIMARY KEY(user_id,course_id),
    FOREIGN KEY(user_id,course_id) REFERENCES course_members
);
CREATE TABLE roadmaps (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES users,
    source text NOT NULL CHECK(source IN ('personal','template','suggested')),
    title title_text NOT NULL
);
CREATE TABLE roadmap_steps (
    roadmap_id uuid REFERENCES roadmaps ON DELETE CASCADE,
    ordinal integer CHECK(ordinal>=0),
    lesson_id uuid NOT NULL REFERENCES lessons,
    PRIMARY KEY(roadmap_id,ordinal)
);

-- Supporting read models. Always bind user_id to the authenticated principal.
CREATE VIEW course_access AS
SELECT c.id AS course_id, u.id AS user_id,
       c.owner_id=u.id AS is_owner,
       c.owner_id=u.id OR coalesce(g.can_edit,false) AS can_edit,
       c.owner_id=u.id OR coalesce(g.can_edit OR g.can_contribute,false) AS can_contribute,
       c.owner_id=u.id OR coalesce(g.can_download,false) AS can_download,
       c.owner_id=u.id OR coalesce(g.can_duplicate,false) AS can_duplicate
FROM courses c CROSS JOIN users u
LEFT JOIN course_grants g ON g.course_id=c.id AND g.user_id=u.id
WHERE c.trash_id IS NULL AND c.purged_at IS NULL
  AND (c.owner_id=u.id OR c.visibility='public' OR (c.visibility='shared' AND g.user_id IS NOT NULL));

CREATE VIEW published_catalog AS
SELECT c.id course_id,c.title course_title,c.template,ch.title chapter_title,
       l.id lesson_id,l.title lesson_title,a.id activity_id,a.title activity_title,
       a.kind,a.estimated_seconds,ch.ordinal chapter_order,l.ordinal lesson_order,a.ordinal activity_order
FROM courses c JOIN chapters ch ON ch.course_id=c.id
JOIN lessons l ON l.chapter_id=ch.id JOIN activities a ON a.lesson_id=l.id
WHERE l.status='published'
  AND c.trash_id IS NULL AND ch.trash_id IS NULL AND l.trash_id IS NULL AND a.trash_id IS NULL
  AND c.purged_at IS NULL AND ch.purged_at IS NULL AND l.purged_at IS NULL AND a.purged_at IS NULL;

CREATE VIEW storage_usage AS
WITH charges AS (
    SELECT a.uploader_id, b.bytes AS used_bytes, 0::bigint AS reserved_bytes
    FROM assets a JOIN blobs b ON b.id=a.blob_id WHERE b.provider='r2'
    UNION ALL
    SELECT uploader_id,0,bytes FROM uploads WHERE asset_id IS NULL AND expires_at>now()
)
SELECT uploader_id, sum(used_bytes)::bigint AS used_bytes, sum(reserved_bytes)::bigint AS reserved_bytes
FROM charges GROUP BY uploader_id;
COMMIT;
