-- Décidé le 31 décembre 2026 : une formation se suit à partir de 10 ans. De 10 à 17 ans, avec l'accord d'un parent ou tuteur.
create or replace function may_learn(u bigint) returns boolean language sql stable as $$
  select exists (select 1 from users p where p.id = u and p.active and p.email_verified_at is not null and p.birth_date is not null and p.birth_date <= current_date - interval '10 years'
    and (p.birth_date <= current_date - interval '18 years' or exists (select 1 from guardian_consents c where c.user_id = p.id and c.granted_at is not null and c.withdrawn_at is null)));
$$;
