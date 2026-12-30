import "server-only";
import type { Q } from "@/lib/db";
import type { User } from "@/lib/permissions";

export type Actor = Pick<User, "id" | "name"> | null;

export const audit = (run: Q, actor: Actor, action: string, type: string, id: string | number, before: object | null = null, after: object | null = null) =>
  run("insert into audit_logs (user_id, actor, action, record_type, record_id, before, after) values ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb)", [
    actor?.id ?? null, actor?.name ?? "Visiteur", action, type, String(id), before && JSON.stringify(before), after && JSON.stringify(after),
  ]);
