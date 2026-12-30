// Met à jour la base en ligne : DATABASE_URL=… npm run db:migrate
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { connection } from "../src/db/connection.mjs";

if (!process.env.DATABASE_URL) { console.error("DATABASE_URL manquante"); process.exit(1); }
const dir = new URL("../src/db/migrations/", import.meta.url);
const client = new pg.Client(connection(process.env.DATABASE_URL, { session: true }));
await client.connect();
try {
  await client.query("select pg_advisory_lock(2026)");
  await client.query("create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())");
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    if ((await client.query("select 1 from schema_migrations where name = $1", [name])).rowCount) { console.log("déjà faite :", name); continue; }
    try {
      await client.query("begin");
      await client.query(readFileSync(new URL(name, dir), "utf8"));
      await client.query("insert into schema_migrations (name) values ($1)", [name]);
      await client.query("commit");
      console.log("appliquée :", name);
    } catch (e) { await client.query("rollback"); throw e; }
  }
  // Supabase ouvre le schéma public à son API web (rôles anon et authenticated). Le site n'utilise pas cette API : on la ferme.
  await client.query(`do $$
declare r text; t record;
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then return; end if;
  for t in select tablename from pg_tables where schemaname = 'public' and tableowner = current_user loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
  revoke execute on all functions in schema public from public;
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on all tables in schema public from %I', r);
      execute format('revoke all on all sequences in schema public from %I', r);
      execute format('revoke all on all functions in schema public from %I', r);
      execute format('alter default privileges in schema public revoke all on tables from %I', r);
      execute format('alter default privileges in schema public revoke all on sequences from %I', r);
      execute format('alter default privileges in schema public revoke all on functions from %I', r);
    end if;
  end loop;
  raise notice 'API web fermée';
end $$`);
} finally { await client.end(); }
