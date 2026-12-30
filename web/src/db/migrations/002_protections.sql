-- Un don vérifié garde ses informations financières : il peut seulement être annulé ou rattaché à un compte.
create function guard_donation() returns trigger language plpgsql as $$
begin
  if old.entry_id is not null and (
      (to_jsonb(new) - array['status','status_note','user_id']) is distinct from (to_jsonb(old) - array['status','status_note','user_id'])
      or (new.status <> old.status and not (old.status = 'verified' and new.status = 'cancelled')))
  then raise exception 'Enregistrement définitif : modification interdite (donations)'; end if;
  return new;
end $$;
create trigger g before update on donations for each row execute function guard_donation();

-- Une dépense payée aussi : elle peut seulement être annulée.
create function guard_expense() returns trigger language plpgsql as $$
begin
  if old.entry_id is not null and (
      (to_jsonb(new) - array['status','status_note']) is distinct from (to_jsonb(old) - array['status','status_note'])
      or (new.status <> old.status and not (old.status = 'paid' and new.status = 'cancelled')))
  then raise exception 'Enregistrement définitif : modification interdite (expenses)'; end if;
  return new;
end $$;
create trigger g before update on expenses for each row execute function guard_expense();

-- Vider une table d'un seul coup contournerait les protections ligne par ligne.
do $$ declare t text; begin
  foreach t in array array['journal_entries','journal_lines','audit_logs','files','donations','donation_proofs','receipts','expenses','incomes','accounts'] loop
    execute format('create trigger z before truncate on %I for each statement execute function refuse_change()', t);
  end loop;
end $$;
