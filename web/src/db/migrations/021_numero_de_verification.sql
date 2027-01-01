-- Certificats : un numéro de vérification unique, tiré au hasard. Il ouvre le certificat sur le site.
-- Le numéro du registre (CF-CERT-2026-000001) se suit, donc se devine : il ne montre jamais de nom.
create function verification_code() returns text language sql volatile as $$
  select upper(regexp_replace(substr(md5(gen_random_uuid()::text), 1, 16), '(.{4})(?=.)', '\1-', 'g'))
$$;
alter table certificates add column code text not null unique default verification_code() check (code ~ '^[0-9A-F]{4}(-[0-9A-F]{4}){3}$');
-- Personne ne choisit ce numéro. Ensuite, guard_certificate interdit de le changer.
create function force_code() returns trigger language plpgsql as $$ begin new.code := verification_code(); return new; end $$;
create trigger n before insert on certificates for each row execute function force_code();
