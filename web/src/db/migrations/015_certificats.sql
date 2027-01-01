-- Certificats : le Fondateur, puis le Président. La base refuse tout autre chemin.
alter table files drop constraint files_kind_check;
alter table files add constraint files_kind_check check (kind in ('proof','document','signature','stamp','receipt','report','media','certificate'));

-- Chaque signataire autorise l'usage de sa propre signature.
create table signatures (
  id bigint generated always as identity primary key, user_id bigint not null references users,
  slot text not null check (slot in ('founder','child_protection','administrator')), title text not null check (title <> ''),
  file_id uuid not null references files, authorized_at timestamptz not null default now(), withdrawn_at timestamptz
);
create unique index signatures_one on signatures (slot) where withdrawn_at is null;
create function guard_signature() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if not holds(new.user_id, new.slot) then raise exception 'Signature refusée : cette personne n''a pas cette fonction'; end if;
    if not exists (select 1 from files where id = new.file_id and kind = 'signature') then raise exception 'Signature refusée : image incorrecte'; end if;
  elsif old.withdrawn_at is not null or (to_jsonb(new) - 'withdrawn_at') is distinct from (to_jsonb(old) - 'withdrawn_at') then raise exception 'Enregistrement définitif : modification interdite (signature)'; end if;
  return new;
end $$;
create trigger g before insert or update on signatures for each row execute function guard_signature();

create table certificates (
  id bigint generated always as identity primary key, public_id uuid not null unique default gen_random_uuid(),
  enrollment_id bigint not null references enrollments, user_id bigint not null references users, course_id bigint not null references courses, attempt_id bigint not null references quiz_attempts,
  revision int not null default 1, name text not null, course_title text not null, score numeric(5,2) not null, achieved_on date not null,
  status text not null default 'pending_founder' check (status in ('pending_founder','pending_president','approved','issued','rejected','correction','revoked')),
  number text unique, issued_at timestamptz, file_id uuid references files, created_at timestamptz not null default now(),
  check ((status in ('issued','revoked')) = (number is not null and issued_at is not null)), check (file_id is null or number is not null)
);
-- Un seul dossier par inscription. Après une révocation, un nouveau dossier est possible.
create unique index certificates_once on certificates (enrollment_id) where status <> 'revoked';
create index on certificates (status, id desc);
create index on certificates (user_id);
create table certificate_decisions (
  id bigint generated always as identity primary key, certificate_id bigint not null references certificates, revision int not null,
  step text not null check (step in ('founder','president','revocation')), decision text not null check (decision in ('approve','reject','correct','revoke')),
  user_id bigint not null references users, actor text not null, capacity text not null, comment text not null default '', decided_at timestamptz not null default now(),
  unique (certificate_id, revision, step), check ((step = 'revocation') = (decision = 'revoke')), check (decision = 'approve' or length(trim(comment)) >= 5)
);
create table certificate_signatures (
  certificate_id bigint not null references certificates, slot text not null, signature_id bigint not null references signatures, name text not null, title text not null, primary key (certificate_id, slot)
);

create function check_decision() returns trigger language plpgsql as $$
declare c certificates; p users;
begin
  select * into c from certificates where id = new.certificate_id for update;
  select * into p from users where id = new.user_id;
  if new.step <> (case c.status when 'pending_founder' then 'founder' when 'pending_president' then 'president' when 'issued' then 'revocation' else '' end) then raise exception 'Décision refusée : ordre incorrect'; end if;
  if p.id = c.user_id then raise exception 'Décision refusée : personne ne décide de son propre certificat'; end if;
  new.capacity := case when new.step <> 'president' and holds(p.id, 'founder') then 'Fondateur' when new.step <> 'founder' and p.active and p.role = 'president' then 'Président' end;
  if new.capacity is null then raise exception 'Décision refusée : fonction incorrecte'; end if;
  if new.step = 'president' and exists (select 1 from certificate_decisions where certificate_id = c.id and revision = c.revision and step = 'founder' and user_id = p.id) then raise exception 'Décision refusée : deux personnes différentes sont nécessaires'; end if;
  new.revision := c.revision; new.actor := p.name; new.decided_at := now();
  return new;
end $$;
create trigger c before insert on certificate_decisions for each row execute function check_decision();
create function apply_decision() returns trigger language plpgsql as $$
begin
  update certificates set status = case new.decision when 'reject' then 'rejected' when 'correct' then 'correction' when 'revoke' then 'revoked' else case new.step when 'founder' then 'pending_president' else 'approved' end end where id = new.certificate_id;
  return null;
end $$;
create trigger d after insert on certificate_decisions for each row execute function apply_decision();

create function guard_certificate() returns trigger language plpgsql as $$
declare n enrollments; a quiz_attempts; decided text; year text;
begin
  if tg_op = 'INSERT' then
    select * into n from enrollments where id = new.enrollment_id;
    if n.status is distinct from 'completed' or not course_done(n.id) then raise exception 'Certificat refusé : formation non terminée'; end if;
    if not exists (select 1 from course_versions where id = n.version_id and certified) then raise exception 'Certificat refusé : formation non certifiante'; end if;
    select t.* into a from quiz_attempts t join quizzes z on z.id = t.quiz_id where t.enrollment_id = n.id and z.kind = 'exam' and t.passed order by t.score desc, t.id limit 1;
    if a.id is null then raise exception 'Certificat refusé : examen non réussi'; end if;
    new.user_id := n.user_id; new.course_id := n.course_id; new.attempt_id := a.id; new.score := a.score; new.achieved_on := a.graded_at::date;
    new.course_title := (select title from course_versions where id = n.version_id);
    new.name := (select official_name from users where id = n.user_id and name_confirmed_at is not null);
    if new.name is null then raise exception 'Certificat refusé : nom officiel non confirmé'; end if;
    new.status := 'pending_founder'; new.revision := 1; new.number := null; new.issued_at := null; new.file_id := null;
    return new;
  end if;
  if (to_jsonb(new) - array['status','revision','name','number','issued_at','file_id']) is distinct from (to_jsonb(old) - array['status','revision','name','number','issued_at','file_id']) then raise exception 'Certificat définitif : modification interdite'; end if;
  if new.status = old.status then
    -- Seul le PDF s'ajoute, une fois.
    if (new.revision, new.name, new.number, new.issued_at) is distinct from (old.revision, old.name, old.number, old.issued_at) or new.file_id is distinct from old.file_id and (old.file_id is not null or old.status <> 'issued') then raise exception 'Certificat définitif : modification interdite'; end if;
    return new;
  end if;
  new.file_id := old.file_id;
  if old.status in ('rejected','correction') and new.status = 'pending_founder' then
    -- Nouveau tour : les accords précédents ne comptent plus.
    new.revision := old.revision + 1; new.name := (select official_name from users where id = old.user_id and name_confirmed_at is not null);
    if new.name is null then raise exception 'Certificat refusé : nom officiel non confirmé'; end if;
    return new;
  end if;
  new.revision := old.revision; new.name := old.name;
  if old.status = 'approved' and new.status = 'issued' then
    if (select count(distinct user_id) from certificate_decisions where certificate_id = old.id and revision = old.revision and decision = 'approve') <> 2 then raise exception 'Délivrance refusée : deux validations sont nécessaires'; end if;
    insert into certificate_signatures (certificate_id, slot, signature_id, name, title)
      select old.id, s.slot, s.id, u.name, s.title from signatures s join users u on u.id = s.user_id where s.withdrawn_at is null and holds(s.user_id, s.slot);
    if (select count(*) from certificate_signatures where certificate_id = old.id) <> 3 then raise exception 'Délivrance refusée : les trois signatures autorisées sont nécessaires'; end if;
    year := extract(year from now())::text;
    insert into counters as k (key, value) values ('certificate:' || year, 1) on conflict (key) do update set value = k.value + 1 returning format('CF-CERT-%s-%s', year, lpad(k.value::text, 6, '0')) into new.number;
    new.issued_at := now();
    return new;
  end if;
  new.number := old.number; new.issued_at := old.issued_at;
  select decision into decided from certificate_decisions where certificate_id = old.id and revision = old.revision
    and step = case old.status when 'pending_founder' then 'founder' when 'pending_president' then 'president' when 'issued' then 'revocation' end;
  if decided is null or new.status is distinct from (case decided when 'reject' then 'rejected' when 'correct' then 'correction' when 'revoke' then 'revoked' else case old.status when 'pending_founder' then 'pending_president' else 'approved' end end)
  then raise exception 'Certificat : aucune décision ne permet ce changement'; end if;
  return new;
end $$;
create trigger g before insert or update on certificates for each row execute function guard_certificate();

create function guard_certificate_signature() returns trigger language plpgsql as $$
begin
  if pg_trigger_depth() < 2 then raise exception 'Signature posée à la délivrance seulement'; end if;
  return new;
end $$;
create trigger g before insert on certificate_signatures for each row execute function guard_certificate_signature();
create trigger u before update on certificate_signatures for each row execute function refuse_change();
create trigger u before update on certificate_decisions for each row execute function refuse_change();
do $$ declare t text; begin
  foreach t in array array['signatures','certificates','certificate_decisions','certificate_signatures'] loop
    execute format('create trigger x before delete on %I for each row execute function refuse_change()', t);
    execute format('create trigger z before truncate on %I for each statement execute function refuse_change()', t);
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;
