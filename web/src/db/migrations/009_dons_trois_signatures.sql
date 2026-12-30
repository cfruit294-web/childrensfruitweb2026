-- Les dons suivent aussi les trois signatures : vérification, décharge et annulation d'un don vérifié.
create or replace function need_approval() returns trigger language plpgsql as $$
declare a approvals; origin text; good boolean;
begin
  if tg_table_name = 'journal_entries' then
    select * into a from approvals where id = new.approval_id;
    if new.kind = 'reversal' then select source_key into origin from journal_entries where id = new.reversal_of and kind = 'donation'; end if;
    good := a.status = 'done' and case
      when new.kind = 'expense' then a.op = 'expense' and a.args->>0 = split_part(new.source_key, ':', 2)
      when new.kind = 'donation' then a.op = 'donation' and a.args->>0 = split_part(new.source_key, ':', 2) and a.validated_at = new.created_at
      when origin is not null then a.op = 'donation_cancel' and a.args->>0 = split_part(origin, ':', 2) and a.validated_at = new.created_at
      else a.validated_at = new.created_at end;
  elsif tg_table_name = 'closed_periods' then
    good := approved_now('period', case when tg_op = 'DELETE' then old.month else new.month end::text);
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
create constraint trigger v after insert or update of status on donations deferrable initially deferred for each row execute function need_approval();
create constraint trigger v after insert on receipts deferrable initially deferred for each row execute function need_approval();
