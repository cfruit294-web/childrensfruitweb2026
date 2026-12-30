import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { requireUser } from "@/lib/auth";
import { ACCESS_KEYS, memberAccess, staffAccess, type AccessMap } from "@/lib/access-rules";
import type { Q } from "@/lib/db";
import { isStaff, type User } from "@/lib/permissions";
import { getSetting } from "@/lib/settings";

const groups = cache(() => getSetting("access"));

/** Règle unique, utilisée par les pages, les fichiers et les messages. */
export const accessOf = async (user: User): Promise<AccessMap> => (isStaff(user) ? staffAccess(user) : memberAccess(user, await groups()));

/** Sans le droit, la page n'existe pas. */
export async function requireAccess(key: keyof AccessMap): Promise<User> {
  const user = await requireUser();
  if (!(await accessOf(user))[key]) notFound();
  return user;
}

/** Les membres qui peuvent voir une rubrique. */
export async function membersWith(run: Q, key: keyof AccessMap) {
  const setting = await getSetting("access", run);
  const list = await run<User>("select id, email, name, role, approved_at is not null approved, email_verified_at is not null verified, access from users where active and role in ('partner','volunteer')");
  return list.filter((u) => memberAccess(u, setting)[key]);
}
export { ACCESS_KEYS };
