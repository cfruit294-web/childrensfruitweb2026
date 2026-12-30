-- Commentaires sous les vidéos : lecture libre, écriture avec un compte.
create table comments (
  id bigint generated always as identity primary key,
  video_id text not null check (video_id ~ '^[A-Za-z0-9_-]{11}$'), video_title text not null, video_href text not null,
  user_id bigint not null references users on delete cascade,
  body text not null check (length(body) between 1 and 1000),
  request_key uuid not null unique,
  hidden_at timestamptz, hidden_by bigint references users, created_at timestamptz not null default now()
);
create index on comments (video_id, id desc) where hidden_at is null;
create index on comments (user_id);
create table comment_reports (
  comment_id bigint not null references comments on delete cascade, user_id bigint not null references users on delete cascade,
  created_at timestamptz not null default now(), primary key (comment_id, user_id)
);
