export const ROLES = {
  super_admin: "Super administrateur",
  finance: "Responsable financier",
  donations: "Responsable des dons",
  accountant: "Comptable",
  volunteers: "Responsable des bénévoles",
  partner: "Partenaire",
  volunteer: "Bénévole",
} as const;
export type Role = keyof typeof ROLES;
export const isRole = (s: string): s is Role => Object.hasOwn(ROLES, s);

export type Permission =
  | "donations.view" | "donations.manage" | "donations.verify"
  | "books.view" | "books.write" | "expenses.write" | "expenses.approve" | "expenses.pay"
  | "projects.manage" | "methods.manage" | "settings.manage" | "users.manage" | "audit.view" | "missions.manage" | "reports.publish" | "comments.manage";

const GRANTS: Record<Role, Permission[] | "all"> = {
  super_admin: "all",
  finance: ["donations.view", "donations.manage", "donations.verify", "books.view", "books.write", "expenses.write", "expenses.approve", "expenses.pay", "projects.manage", "methods.manage", "audit.view", "reports.publish"],
  donations: ["donations.view", "donations.manage"],
  accountant: ["books.view", "books.write", "expenses.write"],
  volunteers: ["missions.manage", "comments.manage"],
  partner: [],
  volunteer: [],
};

export type User = { id: number; email: string; name: string; role: Role; can_verify: boolean; phone: string; country: string; city: string; approved: boolean; verified: boolean; twofa: boolean; /** Exceptions personnelles aux accès du groupe. */ access: { [k in "videos" | "missions" | "activity" | "finance"]?: boolean } };

/** Un responsable des dons ne vérifie que si ce droit lui est donné nommément. */
export function can(user: Pick<User, "role" | "can_verify">, permission: Permission): boolean {
  const grants = GRANTS[user.role];
  return grants === "all" || grants.includes(permission) || (permission === "donations.verify" && user.role === "donations" && user.can_verify);
}
export const isStaff = (user: Pick<User, "role">) => user.role !== "partner" && user.role !== "volunteer";
