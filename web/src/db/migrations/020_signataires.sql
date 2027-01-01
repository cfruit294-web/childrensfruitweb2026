-- Comptabilité : les trois signatures suivent des personnes désignées, plus leur rôle dans le site.
-- Responsable de la comptabilité, puis Vice-président, puis Fondateur. Le super administrateur ne signe pas à leur place.
alter table user_functions drop constraint user_functions_function_check;
alter table user_functions add constraint user_functions_function_check check (function in ('founder','vice_president','accounting','child_protection','administrator','courses'));

create or replace function guard_approval() returns trigger language plpgsql as $$
declare signer bigint; needed text;
begin
  if tg_op = 'INSERT' then
    if new.confirmed_by is not null or new.validated_by is not null or new.status not in ('prepared','submitted') or (new.status = 'submitted') <> (new.submitted_by is not null)
    then raise exception 'Signature refusée : ordre incorrect'; end if;
    if new.status = 'submitted' then signer := new.submitted_by; needed := 'accounting'; end if;
  else
    if (to_jsonb(new) - array['status','submitted_by','submitted_at','confirmed_by','confirmed_at','validated_by','validated_at','closed_by','closed_at','reason','result'])
       is distinct from (to_jsonb(old) - array['status','submitted_by','submitted_at','confirmed_by','confirmed_at','validated_by','validated_at','closed_by','closed_at','reason','result'])
       or old.status not in ('prepared','submitted','confirmed')
    then raise exception 'Enregistrement définitif : modification interdite (approvals)'; end if;
    if new.status = 'submitted' and old.status = 'prepared' then signer := new.submitted_by; needed := 'accounting';
    elsif new.status = 'confirmed' and old.status = 'submitted' then signer := new.confirmed_by; needed := 'vice_president';
    elsif new.status = 'done' and old.status = 'confirmed' then signer := new.validated_by; needed := 'founder';
    elsif new.status not in ('refused','cancelled') or new.closed_by is null then raise exception 'Signature refusée : ordre incorrect'; end if;
    if (needed is distinct from 'accounting' and new.submitted_by is distinct from old.submitted_by)
       or (needed is distinct from 'vice_president' and new.confirmed_by is distinct from old.confirmed_by)
       or (needed is distinct from 'founder' and new.validated_by is distinct from old.validated_by)
    then raise exception 'Signature refusée : signature déjà donnée'; end if;
  end if;
  if needed is not null and holds(signer, needed) is not true then raise exception 'Signature refusée : fonction incorrecte'; end if;
  if new.submitted_by = new.confirmed_by or new.submitted_by = new.validated_by or new.confirmed_by = new.validated_by then raise exception 'Signature refusée : trois personnes différentes sont nécessaires'; end if;
  return new;
end $$;
