-- Il n'y a pas de Président : le Vice-président donne la deuxième validation.
-- C'est une fonction, comme Fondateur : la personne garde son rôle dans l'équipe, même super administrateur.
alter table user_functions drop constraint user_functions_function_check;
alter table user_functions add constraint user_functions_function_check check (function in ('founder','vice_president','child_protection','administrator','courses'));

create or replace function check_decision() returns trigger language plpgsql as $$
declare c certificates; p users;
begin
  select * into c from certificates where id = new.certificate_id for update;
  select * into p from users where id = new.user_id;
  if new.step <> (case c.status when 'pending_founder' then 'founder' when 'pending_president' then 'president' when 'issued' then 'revocation' else '' end) then raise exception 'Décision refusée : ordre incorrect'; end if;
  if p.id = c.user_id then raise exception 'Décision refusée : personne ne décide de son propre certificat'; end if;
  new.capacity := case when new.step <> 'president' and holds(p.id, 'founder') then 'Fondateur'
    when new.step <> 'founder' and (holds(p.id, 'vice_president') or p.active and p.role = 'president') then 'Vice-président' end;
  if new.capacity is null then raise exception 'Décision refusée : fonction incorrecte'; end if;
  if new.step = 'president' and exists (select 1 from certificate_decisions where certificate_id = c.id and revision = c.revision and step = 'founder' and user_id = p.id) then raise exception 'Décision refusée : deux personnes différentes sont nécessaires'; end if;
  new.revision := c.revision; new.actor := p.name; new.decided_at := now();
  return new;
end $$;

-- Textes du certificat, réglables dans la gestion. Un certificat délivré garde son PDF : le modèle ne change que les suivants.
insert into settings (key, value) values ('certificate', '{"color":"gold",
  "fr":{"title":"Certificat de réussite","intro":"Ce certificat est décerné à","body":"qui a terminé avec succès la formation"},
  "en":{"title":"Certificate of Completion","intro":"This certificate is awarded to","body":"who has successfully completed the course"}}') on conflict (key) do nothing;
