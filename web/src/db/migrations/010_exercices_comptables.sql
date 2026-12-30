-- Exercices comptables : des mois entiers, jamais deux exercices pour la même date.
create table fiscal_years (
  id bigint generated always as identity primary key,
  name text not null unique, starts_on date not null, ends_on date not null,
  status text not null default 'open' check (status in ('open','closed')),
  created_by bigint not null references users, created_at timestamptz not null default now(),
  closed_by bigint references users, closed_at timestamptz,
  check (extract(day from starts_on) = 1 and extract(day from ends_on + 1) = 1 and ends_on > starts_on and ends_on < starts_on + interval '18 months'),
  check ((status = 'closed') = (closed_at is not null and closed_by is not null)),
  exclude using gist (daterange(starts_on, ends_on, '[]') with &&)
);
alter table fiscal_years enable row level security;

create function guard_year() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.status = 'closed' then raise exception 'Exercice clôturé : modification interdite'; end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and 'closed' in (old.status, new.status) and (new.name, new.starts_on, new.ends_on) is distinct from (old.name, old.starts_on, old.ends_on)
  then raise exception 'Exercice clôturé : modification interdite'; end if;
  return new;
end $$;
create trigger g before update or delete on fiscal_years for each row execute function guard_year();
create trigger z before truncate on fiscal_years for each statement execute function refuse_change();

-- Les dettes et les emprunts : nécessaires au passif du bilan.
alter table accounts drop constraint accounts_type_check;
alter table accounts add constraint accounts_type_check check (type in ('asset','liability','equity','income','expense'));

-- Clôturer ou rouvrir un exercice demande aussi les trois signatures. Un mois d'un exercice clôturé reste fermé.
create or replace function need_approval() returns trigger language plpgsql as $$
declare a approvals; origin text; good boolean; m date;
begin
  if tg_table_name = 'journal_entries' then
    select * into a from approvals where id = new.approval_id;
    if new.kind = 'reversal' then select source_key into origin from journal_entries where id = new.reversal_of and kind = 'donation'; end if;
    good := a.status = 'done' and case
      when new.kind = 'expense' then a.op = 'expense' and a.args->>0 = split_part(new.source_key, ':', 2)
      when new.kind = 'donation' then a.op = 'donation' and a.args->>0 = split_part(new.source_key, ':', 2) and a.validated_at = new.created_at
      when origin is not null then a.op = 'donation_cancel' and a.args->>0 = split_part(origin, ':', 2) and a.validated_at = new.created_at
      else a.validated_at = new.created_at end;
  elsif tg_table_name = 'fiscal_years' then
    if tg_op = 'INSERT' then good := new.status = 'open';
    else good := new.status = old.status or approved_now('year_close', new.id::text); end if;
  elsif tg_table_name = 'closed_periods' then
    m := case when tg_op = 'DELETE' then old.month else new.month end;
    good := approved_now('period', m::text) or exists (select 1 from fiscal_years y where m between y.starts_on and y.ends_on and approved_now('year_close', y.id::text));
    if tg_op = 'DELETE' and exists (select 1 from fiscal_years y where m between y.starts_on and y.ends_on and y.status = 'closed') then good := false; end if;
  elsif tg_table_name = 'published_reports' then good := new.status <> 'published' or old.status = 'published' or approved_now('report', new.id::text);
  elsif tg_table_name = 'donations' then
    if tg_op = 'INSERT' then good := new.status <> 'verified';
    else good := new.status = old.status
      or (new.status = 'verified' and approved_now('donation', new.id::text))
      or (old.status = 'verified' and approved_now('donation_cancel', new.id::text))
      or 'verified' not in (new.status, old.status);
    end if;
  elsif tg_table_name = 'receipts' then good := approved_now('donation', new.donation_id::text);
  else good := not new.active or approved_now('method', new.id::text) or exists (select 1 from approvals where op = 'method' and args->>0 is null and status = 'done' and validated_at = now());
  end if;
  if good is not true then raise exception 'Validation manquante : trois signatures sont nécessaires (%)', tg_table_name; end if;
  return null;
end $$;
create constraint trigger v after insert or update on fiscal_years deferrable initially deferred for each row execute function need_approval();
