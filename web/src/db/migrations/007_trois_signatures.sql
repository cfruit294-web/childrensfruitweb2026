-- Comptabilité à trois signatures : le responsable comptable soumet, le Président confirme, le super administrateur valide.
alter table users drop constraint users_role_check;
alter table users add constraint users_role_check check (role in ('super_admin','president','finance','donations','accountant','volunteers','partner','volunteer'));

create table approvals (
  id bigint generated always as identity primary key,
  request_key text not null unique,
  op text not null, args jsonb not null default '[]', fields jsonb not null default '{}', file_id uuid references files,
  title text not null, facts jsonb not null default '[]',
  status text not null default 'prepared' check (status in ('prepared','submitted','confirmed','done','refused','cancelled')),
  created_by bigint not null references users, created_at timestamptz not null default now(),
  submitted_by bigint references users, submitted_at timestamptz,
  confirmed_by bigint references users, confirmed_at timestamptz,
  validated_by bigint references users, validated_at timestamptz,
  closed_by bigint references users, closed_at timestamptz, reason text not null default '', result text not null default ''
);
create index on approvals (status, id desc);
-- Une seule demande en cours pour le même élément.
create unique index approvals_open_once on approvals (op, args) where status in ('prepared','submitted','confirmed') and args->>0 is not null;
alter table approvals enable row level security;

-- Le contenu signé ne change plus. Chaque signature exige le bon rôle, dans l'ordre, et trois personnes différentes.
create function guard_approval() returns trigger language plpgsql as $$
declare signer bigint; needed text;
begin
  if tg_op = 'INSERT' then
    if new.confirmed_by is not null or new.validated_by is not null or new.status not in ('prepared','submitted') or (new.status = 'submitted') <> (new.submitted_by is not null)
    then raise exception 'Signature refusée : ordre incorrect'; end if;
    if new.status = 'submitted' then signer := new.submitted_by; needed := 'finance'; end if;
  else
    if (to_jsonb(new) - array['status','submitted_by','submitted_at','confirmed_by','confirmed_at','validated_by','validated_at','closed_by','closed_at','reason','result'])
       is distinct from (to_jsonb(old) - array['status','submitted_by','submitted_at','confirmed_by','confirmed_at','validated_by','validated_at','closed_by','closed_at','reason','result'])
       or old.status not in ('prepared','submitted','confirmed')
    then raise exception 'Enregistrement définitif : modification interdite (approvals)'; end if;
    if new.status = 'submitted' and old.status = 'prepared' then signer := new.submitted_by; needed := 'finance';
    elsif new.status = 'confirmed' and old.status = 'submitted' then signer := new.confirmed_by; needed := 'president';
    elsif new.status = 'done' and old.status = 'confirmed' then signer := new.validated_by; needed := 'super_admin';
    elsif new.status not in ('refused','cancelled') or new.closed_by is null then raise exception 'Signature refusée : ordre incorrect'; end if;
    if (needed is distinct from 'finance' and new.submitted_by is distinct from old.submitted_by)
       or (needed is distinct from 'president' and new.confirmed_by is distinct from old.confirmed_by)
       or (needed is distinct from 'super_admin' and new.validated_by is distinct from old.validated_by)
    then raise exception 'Signature refusée : signature déjà donnée'; end if;
  end if;
  if needed is not null and not exists (select 1 from users where id = signer and active and role = needed) then raise exception 'Signature refusée : rôle incorrect'; end if;
  if new.submitted_by = new.confirmed_by or new.submitted_by = new.validated_by or new.confirmed_by = new.validated_by then raise exception 'Signature refusée : trois personnes différentes sont nécessaires'; end if;
  return new;
end $$;
create trigger g before insert or update on approvals for each row execute function guard_approval();
create trigger d before delete on approvals for each row execute function refuse_change();
create trigger z before truncate on approvals for each statement execute function refuse_change();

-- Contrôles faits à la fin de la transaction : sans demande validée, rien ne s'enregistre.
alter table journal_entries add column approval_id bigint references approvals;
create function approved_now(o text, target text) returns boolean language sql stable as $$
  select exists (select 1 from approvals where op = o and args->>0 = target and status = 'done' and validated_at = now());
$$;
create function need_approval() returns trigger language plpgsql as $$
declare a approvals; good boolean;
begin
  if tg_table_name = 'journal_entries' then
    -- Un don suit son propre contrôle : preuve, puis vérification.
    if new.kind = 'donation' or (new.kind = 'reversal' and exists (select 1 from journal_entries where id = new.reversal_of and kind = 'donation')) then return null; end if;
    select * into a from approvals where id = new.approval_id;
    good := a.status = 'done' and case when new.kind = 'expense' then a.op = 'expense' and a.args->>0 = split_part(new.source_key, ':', 2) else a.validated_at = new.created_at end;
  elsif tg_table_name = 'closed_periods' then
    good := approved_now('period', case when tg_op = 'DELETE' then old.month else new.month end::text);
  elsif tg_table_name = 'published_reports' then good := new.status <> 'published' or old.status = 'published' or approved_now('report', new.id::text);
  else good := not new.active or approved_now('method', new.id::text) or exists (select 1 from approvals where op = 'method' and args->>0 is null and status = 'done' and validated_at = now());
  end if;
  if good is not true then raise exception 'Validation manquante : trois signatures sont nécessaires (%)', tg_table_name; end if;
  return null;
end $$;
create constraint trigger v after insert on journal_entries deferrable initially deferred for each row execute function need_approval();
create constraint trigger v after insert or delete on closed_periods deferrable initially deferred for each row execute function need_approval();
create constraint trigger v after update on published_reports deferrable initially deferred for each row execute function need_approval();
create constraint trigger v after insert or update on payment_methods deferrable initially deferred for each row execute function need_approval();
