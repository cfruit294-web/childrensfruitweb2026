-- Étudiants, fonctions institutionnelles, nom officiel et accord parental.
-- « team » : membre de l'équipe sans autre droit que ses fonctions. « student » : suit des formations, ne fait pas partie de l'équipe.
alter table users drop constraint users_role_check;
alter table users add constraint users_role_check check (role in ('super_admin','president','finance','donations','accountant','volunteers','editor','team','partner','volunteer','student'));
-- Même liste que STAFF dans src/lib/permissions.ts : npm test compare les deux.
create function staff_role(r text) returns boolean language sql immutable as $$
  select r in ('super_admin','president','finance','donations','accountant','volunteers','editor','team');
$$;

alter table users add column first_names text not null default '', add column last_name text not null default '',
  add column official_name text not null default '', add column name_confirmed_at timestamptz, add column birth_date date,
  add constraint name_complete check (name_confirmed_at is null or official_name <> ''),
  add constraint birth_plausible check (birth_date is null or birth_date > date '1900-01-01');

-- Une fonction s'ajoute au rôle. Elle se retire, mais son passé reste lisible.
create table user_functions (
  id bigint generated always as identity primary key,
  user_id bigint not null references users,
  function text not null check (function in ('founder','child_protection','administrator','courses')),
  granted_by bigint not null references users, granted_at timestamptz not null default now(),
  revoked_by bigint references users, revoked_at timestamptz
);
create unique index on user_functions (user_id, function) where revoked_at is null;
-- Un seul Fondateur, un seul responsable de la protection de l'enfance, un seul Administrateur signataire.
create unique index user_functions_single on user_functions (function) where revoked_at is null and function <> 'courses';
alter table user_functions enable row level security;

create function guard_function() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.revoked_at is not null or not exists (select 1 from users where id = new.user_id and active and staff_role(role))
    then raise exception 'Fonction refusée : la personne doit avoir un compte actif de l''équipe'; end if;
  elsif old.revoked_at is not null or new.revoked_at is null
    or (new.user_id, new.function, new.granted_by, new.granted_at) is distinct from (old.user_id, old.function, old.granted_by, old.granted_at)
  then raise exception 'Enregistrement définitif : modification interdite (fonctions)'; end if;
  return new;
end $$;
create trigger g before insert or update on user_functions for each row execute function guard_function();
create trigger d before delete on user_functions for each row execute function refuse_change();
create trigger z before truncate on user_functions for each statement execute function refuse_change();

-- Quitter l'équipe retire les fonctions : elles ne reviennent pas toutes seules.
create function drop_functions() returns trigger language plpgsql as $$
begin
  if not (new.active and staff_role(new.role)) then update user_functions set revoked_at = now() where user_id = new.id and revoked_at is null; end if;
  return null;
end $$;
create trigger f after update of role, active on users for each row execute function drop_functions();

create function holds(u bigint, f text) returns boolean language sql stable as $$
  select exists (select 1 from user_functions x join users p on p.id = x.user_id where x.user_id = u and x.function = f and x.revoked_at is null and p.active and staff_role(p.role));
$$;

-- Accord d'un parent ou tuteur. Le lien secret n'est pas gardé : seulement son empreinte.
create table guardian_consents (
  id bigint generated always as identity primary key,
  user_id bigint not null references users,
  guardian_name text not null check (guardian_name <> ''), relation text not null check (relation in ('parent','guardian')),
  email text not null check (email = lower(email) and email <> ''), phone text not null default '',
  statement text not null check (statement <> ''), -- le texte exact accepté
  token_hash text not null unique, expires_at timestamptz not null,
  requested_at timestamptz not null default now(), granted_at timestamptz, withdrawn_at timestamptz,
  check (withdrawn_at is null or withdrawn_at >= requested_at)
);
create index on guardian_consents (user_id);
create unique index guardian_consents_once on guardian_consents (user_id) where granted_at is not null and withdrawn_at is null;
alter table guardian_consents enable row level security;
create function guard_consent() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.granted_at is not null then raise exception 'Accord refusé : il se donne par le lien envoyé au parent'; end if;
    if exists (select 1 from users where id = new.user_id and email = new.email) then raise exception 'Accord refusé : l''adresse du parent doit être différente de celle de l''étudiant'; end if;
  elsif (to_jsonb(new) - array['granted_at','withdrawn_at']) is distinct from (to_jsonb(old) - array['granted_at','withdrawn_at'])
    or (old.granted_at is not null and new.granted_at is distinct from old.granted_at) or (old.withdrawn_at is not null and new.withdrawn_at is distinct from old.withdrawn_at)
  then raise exception 'Enregistrement définitif : modification interdite (accord parental)';
  elsif old.granted_at is null and new.granted_at is not null and (old.expires_at < now() or old.withdrawn_at is not null) then raise exception 'Accord refusé : lien expiré';
  end if;
  return new;
end $$;
create trigger g before insert or update on guardian_consents for each row execute function guard_consent();
create trigger d before delete on guardian_consents for each row execute function refuse_change();
create trigger z before truncate on guardian_consents for each statement execute function refuse_change();

-- Qui peut suivre une formation : compte actif, e-mail confirmé, date de naissance connue, et accord parental avant 18 ans.
create function may_learn(u bigint) returns boolean language sql stable as $$
  select exists (select 1 from users p where p.id = u and p.active and p.email_verified_at is not null and p.birth_date is not null
    and (p.birth_date <= current_date - interval '18 years' or exists (select 1 from guardian_consents c where c.user_id = p.id and c.granted_at is not null and c.withdrawn_at is null)));
$$;
