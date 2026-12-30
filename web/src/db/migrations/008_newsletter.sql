-- Abonnés à la newsletter. L'adresse sert seulement à envoyer les nouvelles.
create table subscribers (
  id bigint generated always as identity primary key,
  email text not null unique check (email = lower(email) and length(email) between 5 and 150),
  subscribed_at timestamptz not null default now(), unsubscribed_at timestamptz,
  welcome_id bigint references notifications on delete set null
);
create index on subscribers (subscribed_at desc);
