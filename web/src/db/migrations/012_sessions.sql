-- Une session de l'équipe se ferme après une heure sans activité.
alter table sessions add column seen_at timestamptz not null default now();
-- Appareils déjà utilisés par chaque membre de l'équipe : un appareil nouveau déclenche une alerte.
create table devices (
  user_id bigint not null references users on delete cascade, device_hash text not null check (device_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(), primary key (user_id, device_hash)
);
alter table devices enable row level security;
