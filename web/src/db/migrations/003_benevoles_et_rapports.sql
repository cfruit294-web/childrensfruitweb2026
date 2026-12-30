-- Comptes bénévoles, missions, accès réglables et rapports publiés.
alter table users drop constraint users_role_check;
alter table users add constraint users_role_check check (role in ('super_admin','finance','donations','accountant','volunteers','partner','volunteer'));
alter table users add column approved_at timestamptz, add column approved_by bigint references users, add column about text not null default '',
  add column access jsonb not null default '{}'; -- exceptions personnelles : {"finance": false}
update users set approved_at = now() where role not in ('partner','volunteer');
alter table files drop constraint files_kind_check;
alter table files add constraint files_kind_check check (kind in ('proof','document','signature','stamp','receipt','report'));

create table missions (
  id bigint generated always as identity primary key,
  title text not null, description text not null, category text not null default '', place text not null default '', link text not null default '',
  places int not null default 1 check (places between 1 and 1000), due_on date not null,
  status text not null default 'draft' check (status in ('draft','open','closed','cancelled')),
  created_by bigint not null references users, created_at timestamptz not null default now(), published_at timestamptz
);
create index on missions (status, due_on);

-- L'engagement d'une personne : « je le ferai, avant telle date ».
create table commitments (
  id bigint generated always as identity primary key,
  mission_id bigint not null references missions, user_id bigint not null references users,
  promised_on date not null, note text not null default '',
  status text not null default 'committed' check (status in ('committed','submitted','validated','withdrawn')),
  report text not null default '', feedback text not null default '', submitted_at timestamptz,
  validated_by bigint references users, validated_at timestamptz, created_at timestamptz not null default now(),
  check (status <> 'validated' or (validated_by is not null and validated_at is not null))
);
create unique index commitments_once on commitments (mission_id, user_id) where status <> 'withdrawn';
create index on commitments (user_id, status);

-- Un rapport publié garde les chiffres du jour où il a été préparé.
create table published_reports (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('activity','finance')), title text not null, date_from date not null, date_to date not null check (date_to >= date_from),
  message text not null default '', data jsonb not null, file_id uuid references files,
  status text not null default 'draft' check (status in ('draft','published','withdrawn')),
  created_by bigint not null references users, created_at timestamptz not null default now(), published_at timestamptz, published_by bigint references users
);
create function guard_report() returns trigger language plpgsql as $$
begin
  if (to_jsonb(new) - array['status','published_at','published_by']) is distinct from (to_jsonb(old) - array['status','published_at','published_by'])
  then raise exception 'Enregistrement définitif : modification interdite (rapport)'; end if;
  return new;
end $$;
create trigger g before update on published_reports for each row execute function guard_report();
create trigger d before delete on published_reports for each row execute function refuse_change();
create trigger d before delete on commitments for each row execute function refuse_change();

insert into settings (key, value) values ('access', '{"volunteer":{"videos":true,"missions":true,"activity":false,"finance":false},"partner":{"videos":true,"missions":true,"activity":true,"finance":true}}');
