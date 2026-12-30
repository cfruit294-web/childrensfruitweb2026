import { can, type User } from "@/lib/permissions";

export const ACCESS = { videos: "Vidéos", missions: "Missions et tâches", activity: "Rapport d'activité", finance: "Rapport financier" } as const;
export type Access = keyof typeof ACCESS;
export type AccessMap = Record<Access, boolean>;
export const ACCESS_KEYS = Object.keys(ACCESS) as Access[];
export const MEMBER_ROLES = { volunteer: "Bénévoles", partner: "Partenaires" } as const;
export type MemberRole = keyof typeof MEMBER_ROLES;
/** pending : ce qui est déjà ouvert avant la validation du compte. */
export type AccessSetting = Record<MemberRole | "pending", AccessMap>;

const map = (f: (k: Access) => boolean) => Object.fromEntries(ACCESS_KEYS.map((k) => [k, f(k)])) as AccessMap;
/** L'exception personnelle passe avant la règle du groupe. Rien sans e-mail confirmé ; avant la validation, seulement ce que l'équipe a choisi d'ouvrir. */
export const memberAccess = (u: Pick<User, "role" | "approved" | "verified" | "access">, setting: AccessSetting): AccessMap =>
  map((k) => u.verified && (u.approved || setting.pending[k]) && (u.access[k] ?? setting[u.role as MemberRole]?.[k] ?? false));
export const staffAccess = (u: Pick<User, "role" | "can_verify">): AccessMap => map((k) => k !== "finance" || can(u, "books.view"));
