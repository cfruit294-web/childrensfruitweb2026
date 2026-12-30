import "server-only";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { connection } from "@/db/connection.mjs";

type Param = string | number | boolean | null | Uint8Array;
export type Q = <T = Record<string, never>>(sql: string, params?: Param[]) => Promise<T[]>;
type Db = { q: Q; tx: <T>(fn: (q: Q) => Promise<T>) => Promise<T> };

/** En ligne : PostgreSQL par DATABASE_URL. Sur un PC : PostgreSQL embarqué, dans web/.data. */
export const hasDb = () => Boolean(process.env.DATABASE_URL || !process.env.VERCEL);

const INT8 = 20, DATE = 1082, NUMERIC = 1700;
const MIGRATIONS = path.join(/*turbopackIgnore: true*/ process.cwd(), "src/db/migrations");

async function connect(): Promise<Db> {
  if (process.env.DATABASE_URL) {
    const { default: pg } = await import("pg");
    pg.types.setTypeParser(INT8, Number);
    pg.types.setTypeParser(NUMERIC, Number);
    pg.types.setTypeParser(DATE, (s) => s);
    const pool = new pg.Pool({ ...connection(process.env.DATABASE_URL), max: 5, idleTimeoutMillis: 10_000 });
    pool.on("error", (e) => console.error("PostgreSQL :", e.message));
    return {
      q: async (sql, params) => (await pool.query(sql, params)).rows,
      async tx(fn) {
        const client = await pool.connect();
        let broken: Error | undefined;
        try {
          await client.query("begin");
          const result = await fn(async (sql, params) => (await client.query(sql, params)).rows);
          await client.query("commit");
          return result;
        } catch (e) {
          await client.query("rollback").catch((err: Error) => { broken = err; });
          throw e;
        } finally {
          client.release(broken);
        }
      },
    };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.PGLITE_DIR ?? path.join(/*turbopackIgnore: true*/ process.cwd(), ".data/base");
  if (!existsSync(/*turbopackIgnore: true*/ dir)) mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
  const lite = await PGlite.create(dir, { parsers: { [INT8]: Number, [NUMERIC]: Number, [DATE]: (s: string) => s } });
  await lite.exec("create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())");
  for (const name of readdirSync(/*turbopackIgnore: true*/ MIGRATIONS).filter((f) => f.endsWith(".sql")).sort()) {
    if ((await lite.query("select 1 from schema_migrations where name = $1", [name])).rows.length) continue;
    await lite.transaction(async (t) => {
      await t.exec(readFileSync(/*turbopackIgnore: true*/ path.join(MIGRATIONS, name), "utf8"));
      await t.query("insert into schema_migrations (name) values ($1)", [name]);
    });
  }
  return {
    q: async <T>(sql: string, params?: Param[]) => (await lite.query<T>(sql, params)).rows,
    tx: (fn) => lite.transaction((t) => fn(async <T>(sql: string, params?: Param[]) => (await t.query<T>(sql, params)).rows)),
  };
}

const store = globalThis as { __cfDb?: Promise<Db> };
function db(): Promise<Db> {
  if (!hasDb()) throw new Error("DATABASE_URL manquante");
  store.__cfDb ??= connect().catch((e) => { store.__cfDb = undefined; throw e; });
  return store.__cfDb;
}

export const q: Q = async (sql, params) => (await db()).q(sql, params);
export const tx = async <T>(fn: (q: Q) => Promise<T>): Promise<T> => (await db()).tx(fn);
export const one = async <T>(sql: string, params?: Param[], run: Q = q): Promise<T | undefined> => (await run<T>(sql, params))[0];
