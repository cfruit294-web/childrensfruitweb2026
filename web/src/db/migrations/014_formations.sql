-- Formations, suivi et examens. Une version publiée ne change plus : une modification crée la version suivante.
create table course_categories (id bigint generated always as identity primary key, name text not null unique check (name <> ''), position int not null default 0);
create table courses (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'), category_id bigint references course_categories,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_by bigint not null references users, created_at timestamptz not null default now()
);
create table course_versions (
  id bigint generated always as identity primary key,
  course_id bigint not null references courses, number int not null check (number > 0),
  status text not null default 'draft' check (status in ('draft','published')),
  title text not null check (title <> ''), summary text not null default '', description text not null default '', objectives text not null default '',
  level text not null default 'beginner' check (level in ('beginner','intermediate','advanced')), minutes int not null default 0 check (minutes >= 0),
  cover text not null default '', certified boolean not null default false, sequential boolean not null default true,
  created_by bigint not null references users, created_at timestamptz not null default now(), published_by bigint references users, published_at timestamptz,
  unique (course_id, number), unique (id, course_id),
  check ((status = 'published') = (published_by is not null and published_at is not null))
);
create unique index course_versions_one_draft on course_versions (course_id) where status = 'draft';

-- « key » : le même chapitre, la même leçon ou la même ressource d'une version à l'autre.
create table chapters (
  id bigint generated always as identity primary key, version_id bigint not null references course_versions on delete cascade,
  key uuid not null default gen_random_uuid(), title text not null check (title <> ''), summary text not null default '', position int not null,
  unique (id, version_id), unique (version_id, key), unique (version_id, position) deferrable initially deferred
);
create table lessons (
  id bigint generated always as identity primary key, version_id bigint not null, chapter_id bigint not null,
  key uuid not null default gen_random_uuid(), title text not null check (title <> ''), summary text not null default '', position int not null, required boolean not null default true,
  foreign key (chapter_id, version_id) references chapters (id, version_id) on delete cascade,
  unique (id, version_id), unique (version_id, key), unique (chapter_id, position) deferrable initially deferred
);
-- Le fichier est dans le stockage externe. Ici, seulement sa fiche.
create table media_objects (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('mp4','pdf','image','document')), storage_key text not null unique, name text not null, mime text not null, size bigint not null check (size > 0),
  status text not null default 'pending' check (status in ('pending','ready','rejected')),
  uploaded_by bigint not null references users, created_at timestamptz not null default now(), checked_at timestamptz,
  check ((status = 'pending') = (checked_at is null))
);
create table resources (
  id bigint generated always as identity primary key, version_id bigint not null, lesson_id bigint not null,
  key uuid not null default gen_random_uuid(), kind text not null check (kind in ('youtube','mp4','pdf','text','document')),
  title text not null check (title <> ''), position int not null, required boolean not null default true,
  video_id text check (video_id ~ '^[A-Za-z0-9_-]{11}$'), media_id uuid references media_objects, body text not null default '', transcript text not null default '',
  seconds int check (seconds > 0), pages int check (pages between 1 and 5000),
  complete_percent int not null default 90 check (complete_percent between 1 and 100), required_pages int[],
  foreign key (lesson_id, version_id) references lessons (id, version_id) on delete cascade,
  unique (id, version_id), unique (version_id, key), unique (lesson_id, position) deferrable initially deferred,
  check ((kind = 'youtube') = (video_id is not null)), check ((kind in ('mp4','pdf','document')) = (media_id is not null)),
  check (kind not in ('youtube','mp4') or seconds is not null), check (kind <> 'pdf' or pages is not null), check (kind <> 'text' or body <> ''),
  check (required_pages is null or (kind = 'pdf' and cardinality(required_pages) > 0 and 1 <= all (required_pages) and pages >= all (required_pages)))
);
create index on resources (media_id);

-- ─── Banque de questions et examens ───
create table questions (
  id bigint generated always as identity primary key, course_id bigint not null references courses, chapter_key uuid,
  kind text not null check (kind in ('single','multiple','boolean','short','open','case')),
  body text not null check (body <> ''), choices jsonb not null default '[]' check (jsonb_typeof(choices) = 'array'), -- [{"id":"a","text":"…"}]
  answer jsonb not null default 'null', explanation text not null default '', source text not null default '',
  difficulty int not null default 1 check (difficulty between 1 and 3), points int not null default 1 check (points between 1 and 100),
  origin text not null default 'human' check (origin in ('human','ai')),
  status text not null default 'draft' check (status in ('draft','approved','retired')),
  created_by bigint not null references users, created_at timestamptz not null default now(), approved_by bigint references users, approved_at timestamptz,
  check (status <> 'approved' or (approved_by is not null and approved_at is not null)),
  check (kind not in ('single','multiple','boolean') or jsonb_array_length(choices) >= 2),
  check (kind in ('open','case') or jsonb_typeof(answer) <> 'null'),
  check (origin <> 'ai' or source <> '')
);
create index on questions (course_id, status);
create function guard_question() returns trigger language plpgsql as $$
begin
  if old.status = 'approved' and new.status = 'approved' and (to_jsonb(new) - 'chapter_key') is distinct from (to_jsonb(old) - 'chapter_key')
  then raise exception 'Question validée : remettez-la en brouillon avant de la modifier'; end if;
  return new;
end $$;
create trigger g before update on questions for each row execute function guard_question();

create table quizzes (
  id bigint generated always as identity primary key, version_id bigint not null references course_versions on delete cascade, chapter_id bigint,
  kind text not null check (kind in ('quiz','exam')), title text not null check (title <> ''), required boolean not null default true,
  question_count int not null check (question_count between 1 and 200), pass_score int not null default 80 check (pass_score between 1 and 100),
  minutes int check (minutes between 1 and 600), max_attempts int check (max_attempts between 1 and 100), wait_hours int not null default 0 check (wait_hours between 0 and 8760),
  shuffle boolean not null default true,
  foreign key (chapter_id, version_id) references chapters (id, version_id) on delete cascade,
  unique (id, version_id), check ((kind = 'exam') = (chapter_id is null)), check (kind <> 'exam' or required)
);
create unique index quizzes_one_exam on quizzes (version_id) where kind = 'exam';
create table quiz_questions (
  quiz_id bigint not null, version_id bigint not null, question_id bigint not null references questions, position int not null default 0,
  primary key (quiz_id, question_id), foreign key (quiz_id, version_id) references quizzes (id, version_id) on delete cascade
);
create index on quiz_questions (question_id);

create function freeze_version() returns trigger language plpgsql as $$
declare v course_versions;
begin
  -- « for share » : personne ne publie la version pendant cette modification.
  for v in select * from course_versions where id in (case when tg_op <> 'DELETE' then new.version_id end, case when tg_op <> 'INSERT' then old.version_id end) for share loop
    if v.status <> 'draft' then raise exception 'Version publiée : créez une nouvelle version pour la modifier'; end if;
  end loop;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
do $$ declare t text; begin
  foreach t in array array['chapters','lessons','resources','quizzes','quiz_questions'] loop
    execute format('create trigger f before insert or update or delete on %I for each row execute function freeze_version()', t);
  end loop;
end $$;

create function guard_version() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then raise exception 'Publication refusée : une version commence en brouillon'; end if;
    return new;
  end if;
  if old.status = 'published' then raise exception 'Version publiée : créez une nouvelle version pour la modifier'; end if;
  if tg_op = 'DELETE' then return old; end if;
  if (new.course_id, new.number) is distinct from (old.course_id, old.number) then raise exception 'Version : cours et numéro définitifs'; end if;
  if new.status = 'published' then
    if not exists (select 1 from lessons where version_id = new.id and required) then raise exception 'Publication refusée : il faut au moins une leçon obligatoire'; end if;
    if exists (select 1 from lessons l where l.version_id = new.id and not exists (select 1 from resources r where r.lesson_id = l.id)) then raise exception 'Publication refusée : une leçon est vide'; end if;
    if exists (select 1 from resources r join media_objects m on m.id = r.media_id where r.version_id = new.id and (m.status <> 'ready' or m.kind <> r.kind)) then raise exception 'Publication refusée : un fichier n''est pas prêt'; end if;
    if new.certified and not exists (select 1 from quizzes where version_id = new.id and kind = 'exam') then raise exception 'Publication refusée : une formation certifiante demande un examen final'; end if;
    if exists (select 1 from quizzes z where z.version_id = new.id and z.question_count > (select count(*) from quiz_questions where quiz_id = z.id)) then raise exception 'Publication refusée : un questionnaire n''a pas assez de questions'; end if;
    if exists (select 1 from quiz_questions x join questions u on u.id = x.question_id where x.version_id = new.id and (u.status <> 'approved' or u.course_id <> new.course_id)) then raise exception 'Publication refusée : une question n''est pas validée'; end if;
  end if;
  return new;
end $$;
create trigger g before insert or update or delete on course_versions for each row execute function guard_version();

-- ─── Inscriptions et progression ───
create table enrollments (
  id bigint generated always as identity primary key, user_id bigint not null references users, course_id bigint not null, version_id bigint not null,
  status text not null default 'active' check (status in ('active','completed','withdrawn')),
  enrolled_at timestamptz not null default now(), completed_at timestamptz,
  foreign key (version_id, course_id) references course_versions (id, course_id), unique (id, version_id),
  check (status <> 'completed' or completed_at is not null)
);
create unique index enrollments_once on enrollments (user_id, course_id) where status <> 'withdrawn';
create index on enrollments (course_id, status);
create table lesson_progress (
  enrollment_id bigint not null, version_id bigint not null, lesson_id bigint not null,
  started_at timestamptz not null default now(), completed_at timestamptz, primary key (enrollment_id, lesson_id),
  foreign key (enrollment_id, version_id) references enrollments (id, version_id), foreign key (lesson_id, version_id) references lessons (id, version_id)
);
create table resource_progress (
  enrollment_id bigint not null, version_id bigint not null, resource_id bigint not null,
  position int not null default 0 check (position >= 0), percent int not null default 0 check (percent between 0 and 100), seen_pages int[] not null default '{}',
  seconds_spent int not null default 0 check (seconds_spent >= 0),
  started_at timestamptz not null default now(), updated_at timestamptz not null default now(), completed_at timestamptz, primary key (enrollment_id, resource_id),
  foreign key (enrollment_id, version_id) references enrollments (id, version_id), foreign key (resource_id, version_id) references resources (id, version_id)
);
create table quiz_attempts (
  id bigint generated always as identity primary key, enrollment_id bigint not null, version_id bigint not null, quiz_id bigint not null, number int not null default 0,
  status text not null default 'in_progress' check (status in ('in_progress','submitted','graded')),
  started_at timestamptz not null default now(), deadline_at timestamptz, submitted_at timestamptz, graded_at timestamptz, graded_by bigint references users,
  score numeric(5,2), passed boolean, unique (enrollment_id, quiz_id, number), unique (id, quiz_id),
  foreign key (enrollment_id, version_id) references enrollments (id, version_id), foreign key (quiz_id, version_id) references quizzes (id, version_id),
  check ((status = 'graded') = (score is not null and passed is not null and graded_at is not null))
);
create unique index quiz_attempts_one_open on quiz_attempts (enrollment_id, quiz_id) where status = 'in_progress';
create index on quiz_attempts (status) where status = 'submitted';
-- La copie de l'étudiant. « correction » ne part jamais vers le navigateur avant la note.
create table attempt_answers (
  attempt_id bigint not null, quiz_id bigint not null, position int not null, question_id bigint not null,
  kind text not null, points int not null, question jsonb not null, correction jsonb not null,
  answer jsonb, saved_at timestamptz, awarded numeric(5,2), comment text not null default '',
  primary key (attempt_id, position), unique (attempt_id, question_id),
  foreign key (attempt_id, quiz_id) references quiz_attempts (id, quiz_id), foreign key (quiz_id, question_id) references quiz_questions (quiz_id, question_id),
  check (awarded between 0 and points)
);

create function quiz_passed(e bigint, z bigint) returns boolean language sql stable as $$
  select exists (select 1 from quiz_attempts where enrollment_id = e and quiz_id = z and passed);
$$;
create function lesson_done(e bigint, l bigint) returns boolean language sql stable as $$
  select exists (select 1 from lesson_progress where enrollment_id = e and lesson_id = l and completed_at is not null);
$$;
-- Un chapitre s'ouvre quand tout ce qui est obligatoire avant lui est terminé.
create function chapter_open(e bigint, c bigint) returns boolean language sql stable as $$
  select exists (select 1 from enrollments n join course_versions v on v.id = n.version_id join chapters h on h.version_id = v.id where n.id = e and h.id = c and (not v.sequential or (
    not exists (select 1 from chapters b join lessons l on l.chapter_id = b.id where b.version_id = v.id and b.position < h.position and l.required and not lesson_done(e, l.id))
    and not exists (select 1 from chapters b join quizzes z on z.chapter_id = b.id where b.version_id = v.id and b.position < h.position and z.required and not quiz_passed(e, z.id)))));
$$;
create function lessons_done(e bigint) returns boolean language sql stable as $$
  select not exists (select 1 from enrollments n join lessons l on l.version_id = n.version_id where n.id = e and l.required and not lesson_done(e, l.id))
    and not exists (select 1 from enrollments n join quizzes z on z.version_id = n.version_id where n.id = e and z.kind = 'quiz' and z.required and not quiz_passed(e, z.id));
$$;
create function course_done(e bigint) returns boolean language sql stable as $$
  select lessons_done(e) and not exists (select 1 from enrollments n join quizzes z on z.version_id = n.version_id where n.id = e and z.kind = 'exam' and not quiz_passed(e, z.id));
$$;
create function may_study(e bigint) returns boolean language sql stable as $$
  select exists (select 1 from enrollments where id = e and status <> 'withdrawn' and may_learn(user_id));
$$;

create function guard_enrollment() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'active' or new.completed_at is not null then raise exception 'Inscription refusée : une formation commence à zéro'; end if;
    if not may_learn(new.user_id) then raise exception 'Inscription refusée : e-mail confirmé, date de naissance et accord parental avant 18 ans'; end if;
    if not exists (select 1 from course_versions v join courses c on c.id = v.course_id where v.id = new.version_id and v.status = 'published' and c.status = 'published') then raise exception 'Inscription refusée : formation non publiée'; end if;
    return new;
  end if;
  if (new.user_id, new.course_id, new.version_id, new.enrolled_at) is distinct from (old.user_id, old.course_id, old.version_id, old.enrolled_at) or old.status <> 'active' and new is distinct from old
  then raise exception 'Enregistrement définitif : modification interdite (inscription)'; end if;
  if new.status = 'completed' then
    if not course_done(new.id) then raise exception 'Formation non terminée'; end if;
    new.completed_at := coalesce(old.completed_at, now());
  elsif new.completed_at is not null then raise exception 'Formation non terminée'; end if;
  return new;
end $$;
create trigger g before insert or update on enrollments for each row execute function guard_enrollment();

create function guard_lesson_progress() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and ((new.enrollment_id, new.lesson_id, new.started_at) is distinct from (old.enrollment_id, old.lesson_id, old.started_at) or (old.completed_at is not null and new.completed_at is distinct from old.completed_at))
  then raise exception 'Enregistrement définitif : modification interdite (progression)'; end if;
  if not may_study(new.enrollment_id) then raise exception 'Accès à la formation suspendu'; end if;
  if not chapter_open(new.enrollment_id, (select chapter_id from lessons where id = new.lesson_id)) then raise exception 'Chapitre verrouillé'; end if;
  if new.completed_at is not null and exists (select 1 from resources r where r.lesson_id = new.lesson_id and r.required
    and not exists (select 1 from resource_progress p where p.enrollment_id = new.enrollment_id and p.resource_id = r.id and p.completed_at is not null))
  then raise exception 'Leçon non terminée'; end if;
  return new;
end $$;
create trigger g before insert or update on lesson_progress for each row execute function guard_lesson_progress();

-- Le navigateur annonce l'avancement : le serveur refuse un temps plus long que le temps réel, et une fin sans lecture suffisante.
create function guard_resource_progress() returns trigger language plpgsql as $$
declare r resources; gained int;
begin
  select * into r from resources where id = new.resource_id;
  if not may_study(new.enrollment_id) then raise exception 'Accès à la formation suspendu'; end if;
  if not chapter_open(new.enrollment_id, (select chapter_id from lessons where id = r.lesson_id)) then raise exception 'Chapitre verrouillé'; end if;
  if tg_op = 'INSERT' then
    if new.seconds_spent > 60 then raise exception 'Progression impossible'; end if;
    new.started_at := clock_timestamp();
  else
    if (new.enrollment_id, new.resource_id, new.started_at) is distinct from (old.enrollment_id, old.resource_id, old.started_at) or (old.completed_at is not null and new.completed_at is distinct from old.completed_at)
    then raise exception 'Enregistrement définitif : modification interdite (progression)'; end if;
    gained := new.seconds_spent - old.seconds_spent;
    if gained < 0 or gained > extract(epoch from clock_timestamp() - old.updated_at) + 5 then raise exception 'Progression impossible'; end if;
  end if;
  new.updated_at := clock_timestamp();
  if new.completed_at is not null and (tg_op = 'INSERT' or old.completed_at is null) then
    -- Une vidéo peut se lire deux fois plus vite, pas davantage.
    if r.kind in ('youtube','mp4') and (new.percent < r.complete_percent or new.seconds_spent * 2 < r.seconds * r.complete_percent / 100.0) then raise exception 'Vidéo non terminée'; end if;
    if r.kind = 'pdf' and not coalesce(r.required_pages, array(select generate_series(1, r.pages))) <@ new.seen_pages then raise exception 'Document non terminé'; end if;
    new.completed_at := clock_timestamp();
  end if;
  return new;
end $$;
create trigger g before insert or update on resource_progress for each row execute function guard_resource_progress();

-- ─── Tentatives : la base choisit les questions, tient le temps et calcule la note ───
create function guard_attempt() returns trigger language plpgsql as $$
declare z quizzes; last quiz_attempts; got numeric; total numeric;
begin
  select * into z from quizzes where id = new.quiz_id;
  if tg_op = 'INSERT' then
    perform 1 from enrollments where id = new.enrollment_id for update;
    if not may_study(new.enrollment_id) then raise exception 'Accès à la formation suspendu'; end if;
    if z.kind = 'exam' and not lessons_done(new.enrollment_id) then raise exception 'Examen verrouillé : terminez d''abord les leçons et les questionnaires obligatoires'; end if;
    if z.kind = 'quiz' and not chapter_open(new.enrollment_id, z.chapter_id) then raise exception 'Chapitre verrouillé'; end if;
    select * into last from quiz_attempts where enrollment_id = new.enrollment_id and quiz_id = new.quiz_id order by number desc limit 1;
    if last.status in ('in_progress','submitted') then raise exception 'Tentative refusée : la précédente n''est pas terminée'; end if;
    if last.number >= z.max_attempts then raise exception 'Tentative refusée : nombre maximum atteint'; end if;
    if last.submitted_at + z.wait_hours * interval '1 hour' > now() then raise exception 'Tentative refusée : délai d''attente en cours'; end if;
    new.number := coalesce(last.number, 0) + 1; new.status := 'in_progress'; new.started_at := now(); new.deadline_at := now() + z.minutes * interval '1 minute';
    new.submitted_at := null; new.graded_at := null; new.graded_by := null; new.score := null; new.passed := null;
    return new;
  end if;
  if (new.enrollment_id, new.version_id, new.quiz_id, new.number, new.started_at, new.deadline_at) is distinct from (old.enrollment_id, old.version_id, old.quiz_id, old.number, old.started_at, old.deadline_at) or old.status = 'graded'
  then raise exception 'Enregistrement définitif : modification interdite (tentative)'; end if;
  if old.status = 'in_progress' and new.status = 'submitted' then
    new.submitted_at := clock_timestamp(); new.score := null; new.passed := null; new.graded_at := null; new.graded_by := null;
  elsif old.status = 'submitted' and new.status = 'graded' then
    if exists (select 1 from attempt_answers where attempt_id = new.id and awarded is null) then raise exception 'Correction incomplète'; end if;
    if new.graded_by is null and exists (select 1 from attempt_answers where attempt_id = new.id and kind in ('open','case')) then raise exception 'Correction par une personne nécessaire'; end if;
    select sum(awarded), sum(points) into got, total from attempt_answers where attempt_id = new.id;
    new.submitted_at := old.submitted_at; new.score := trunc(100 * got / total, 2); new.passed := new.score >= z.pass_score; new.graded_at := now();
  else raise exception 'Tentative : ordre incorrect'; end if;
  return new;
end $$;
create trigger g before insert or update on quiz_attempts for each row execute function guard_attempt();

create function draw_questions() returns trigger language plpgsql as $$
begin
  insert into attempt_answers (attempt_id, quiz_id, position, question_id, kind, points, question, correction)
  select new.id, new.quiz_id, row_number() over (), s.id, s.kind, s.points,
    jsonb_build_object('body', s.body, 'choices', (select coalesce(jsonb_agg(c order by case when s.shuffle and s.kind <> 'boolean' then random() else o end), '[]') from jsonb_array_elements(s.choices) with ordinality x(c, o))),
    jsonb_build_object('answer', s.answer, 'explanation', s.explanation)
  from (select u.*, z.shuffle from quizzes z join quiz_questions x on x.quiz_id = z.id join questions u on u.id = x.question_id where z.id = new.quiz_id
    order by case when z.shuffle then random() else x.position end, u.id limit (select question_count from quizzes where id = new.quiz_id)) s;
  return null;
end $$;
create trigger q after insert on quiz_attempts for each row execute function draw_questions();

create function guard_answer() returns trigger language plpgsql as $$
declare a quiz_attempts;
begin
  if tg_op = 'INSERT' then
    if pg_trigger_depth() < 2 then raise exception 'Questions choisies par le site seulement'; end if;
    return new;
  end if;
  if (to_jsonb(new) - array['answer','saved_at','awarded','comment']) is distinct from (to_jsonb(old) - array['answer','saved_at','awarded','comment']) then raise exception 'Enregistrement définitif : modification interdite (copie)'; end if;
  select * into a from quiz_attempts where id = new.attempt_id for share;
  if new.answer is distinct from old.answer then
    if a.status <> 'in_progress' then raise exception 'Copie déjà rendue'; end if;
    if clock_timestamp() > a.deadline_at + interval '10 seconds' then raise exception 'Temps écoulé'; end if;
    new.saved_at := clock_timestamp();
  end if;
  if (new.awarded, new.comment) is distinct from (old.awarded, old.comment) and a.status <> 'submitted' then raise exception 'Correction refusée : copie non rendue ou déjà notée'; end if;
  return new;
end $$;
create trigger g before insert or update on attempt_answers for each row execute function guard_answer();

do $$ declare t text; begin
  foreach t in array array['enrollments','lesson_progress','resource_progress','quiz_attempts','attempt_answers'] loop
    execute format('create trigger d before delete on %I for each row execute function refuse_change()', t);
    execute format('create trigger z before truncate on %I for each statement execute function refuse_change()', t);
  end loop;
  foreach t in array array['course_categories','courses','course_versions','chapters','lessons','media_objects','resources','questions','quizzes','quiz_questions','enrollments','lesson_progress','resource_progress','quiz_attempts','attempt_answers'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;
