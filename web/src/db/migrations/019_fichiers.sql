-- Vidéos MP4 et PDF : l'envoi se fait par morceaux vers le stockage externe. Ici, sa référence, la miniature et les tailles permises.
alter table media_objects add column upload_id text, add column poster uuid references files;
insert into settings (key, value) values ('media', '{"video":500,"pdf":50}') on conflict (key) do nothing;
