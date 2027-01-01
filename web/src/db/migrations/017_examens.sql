-- Langue d'une formation : pour l'afficher aux étudiants et lire correctement son texte.
alter table course_versions add column language text not null default 'fr' check (language in ('fr','en'));

-- Un essai de plus, accordé par une personne avec sa raison. Il ne s'efface pas.
create table attempt_grants (
  id bigint generated always as identity primary key, enrollment_id bigint not null, version_id bigint not null, quiz_id bigint not null,
  reason text not null check (reason <> ''), granted_by bigint not null references users, created_at timestamptz not null default now(),
  foreign key (enrollment_id, version_id) references enrollments (id, version_id), foreign key (quiz_id, version_id) references quizzes (id, version_id)
);
create index on attempt_grants (enrollment_id, quiz_id);
create trigger d before update or delete on attempt_grants for each row execute function refuse_change();
create trigger z before truncate on attempt_grants for each statement execute function refuse_change();
alter table attempt_grants enable row level security;

create or replace function guard_attempt() returns trigger language plpgsql as $$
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
    if last.number >= z.max_attempts + (select count(*) from attempt_grants where enrollment_id = new.enrollment_id and quiz_id = new.quiz_id) then raise exception 'Tentative refusée : nombre maximum atteint'; end if;
    if last.submitted_at + z.wait_hours * interval '1 hour' > now() then raise exception 'Tentative refusée : délai d''attente en cours'; end if;
    new.number := coalesce(last.number, 0) + 1; new.status := 'in_progress'; new.started_at := now(); new.deadline_at := now() + z.minutes * interval '1 minute';
    new.submitted_at := null; new.graded_at := null; new.graded_by := null; new.score := null; new.passed := null;
    return new;
  end if;
  if (new.enrollment_id, new.version_id, new.quiz_id, new.number, new.started_at, new.deadline_at) is distinct from (old.enrollment_id, old.version_id, old.quiz_id, old.number, old.started_at, old.deadline_at) or old.status = 'graded'
  then raise exception 'Enregistrement définitif : modification interdite (tentative)'; end if;
  if old.status = 'in_progress' and new.status = 'submitted' then
    new.submitted_at := least(clock_timestamp(), old.deadline_at); new.score := null; new.passed := null; new.graded_at := null; new.graded_by := null;
  elsif old.status = 'submitted' and new.status = 'graded' then
    if exists (select 1 from attempt_answers where attempt_id = new.id and awarded is null) then raise exception 'Correction incomplète'; end if;
    if new.graded_by is null and exists (select 1 from attempt_answers where attempt_id = new.id and kind in ('open','case')) then raise exception 'Correction par une personne nécessaire'; end if;
    if new.graded_by = (select user_id from enrollments where id = new.enrollment_id) then raise exception 'Correction refusée : personne ne corrige sa propre copie'; end if;
    select sum(awarded), sum(points) into got, total from attempt_answers where attempt_id = new.id;
    new.submitted_at := old.submitted_at; new.score := trunc(100 * got / total, 2); new.passed := new.score >= z.pass_score; new.graded_at := now();
  else raise exception 'Tentative : ordre incorrect'; end if;
  return new;
end $$;
