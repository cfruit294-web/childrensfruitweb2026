// Outillage des tests : charge le vrai code de src/ et ouvre une base jetable, en mémoire.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { PGlite } from "@electric-sql/pglite";

const src = new URL("../src/", import.meta.url);
registerHooks({ resolve(name, context, next) {
  if (name === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
  if (name === "next/root-params") return { url: "data:text/javascript,export const lang = async () => 'fr'", shortCircuit: true };
  if (/^next\/[a-z]+$/.test(name)) return next(`${name}.js`, context);
  if (context.parentURL?.startsWith(src.href) && /^\.\/[a-z-]+$/.test(name)) return next(`${name}.ts`, context);
  if (!name.startsWith("@/")) return next(name, context);
  if (name.endsWith(".json")) return { ...next(new URL(name.slice(2), src).href, { ...context, importAttributes: { type: "json" } }), importAttributes: { type: "json" } };
  const url = new URL(name.slice(2), src);
  return next(existsSync(url) ? url.href : `${url.href}.ts`, context);
} });
export async function openBase() {
  const db = await PGlite.create({ parsers: { 20: Number, 1700: Number, 1082: (s) => s } }), dir = new URL("db/migrations/", src);
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(new URL(f, dir), "utf8"));
  return { db, q: async (sql, p) => (await db.query(sql, p)).rows, tx: (fn) => db.transaction((t) => fn(async (sql, p) => (await t.query(sql, p)).rows)) };
}
export const fields = (reader, o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return reader(f); };
