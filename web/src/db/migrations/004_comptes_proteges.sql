-- E-mail vérifié, double authentification, connexion Google et Facebook.
alter table users alter column password_hash drop not null; -- vide : compte ouvert avec Google ou Facebook
alter table users add column email_verified_at timestamptz,
  add column totp_secret text, add column totp_enabled_at timestamptz, add column totp_step bigint not null default 0, add column recovery text[] not null default '{}',
  add constraint totp_complete check (totp_enabled_at is null or totp_secret is not null);
update users set email_verified_at = now() where role not in ('partner','volunteer');

create table email_codes (
  user_id bigint primary key references users on delete cascade,
  code_hash text not null, attempts int not null default 0, expires_at timestamptz not null
);
create table identities (
  provider text not null check (provider in ('google','facebook')), subject text not null,
  user_id bigint not null references users on delete cascade, created_at timestamptz not null default now(),
  primary key (provider, subject), unique (user_id, provider)
);
-- « pending » : ce que voit un compte à l'e-mail vérifié, avant la validation par l'équipe. Rien au départ.
update settings set value = value || '{"pending":{"videos":false,"missions":false,"activity":false,"finance":false}}' where key = 'access';
