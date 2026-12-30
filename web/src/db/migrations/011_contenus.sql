-- Articles, posts et vidéos gérés depuis le tableau de bord. « draft » est en préparation, « live » est ce que le public voit.
create table contents (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('article','post','video')), slug text not null,
  draft jsonb not null, live jsonb,
  state text not null default 'draft' check (state in ('draft','submitted','live')), online boolean not null default false, rev int not null default 1,
  note text not null default '',
  author_id bigint not null references users, submitted_by bigint references users, submitted_at timestamptz,
  approved_by bigint references users, approved_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (not online or live is not null), check (state <> 'submitted' or (submitted_by is not null and submitted_at is not null))
);
create unique index on contents ((kind = 'video'), slug);
alter table contents enable row level security;
-- Nombre de comptes nécessaires pour publier un contenu (1 ou 2).
insert into settings (key, value) values ('publishing', '{"accounts": 2}');

alter table users drop constraint users_role_check;
alter table users add constraint users_role_check check (role in ('super_admin','president','finance','donations','accountant','volunteers','editor','partner','volunteer'));
alter table files drop constraint files_kind_check;
alter table files add constraint files_kind_check check (kind in ('proof','document','signature','stamp','receipt','report','media'));
-- Une photo d'article peut être supprimée sur demande. Les pièces comptables restent définitives.
drop trigger t on files;
create trigger t before update on files for each row execute function refuse_change();
create trigger d before delete on files for each row when (old.kind <> 'media') execute function refuse_change();
