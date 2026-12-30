export const ROLES = {
  super_admin: "Super administrateur",
  president: "Président",
  finance: "Responsable comptable",
  donations: "Responsable des dons",
  accountant: "Comptable",
  volunteers: "Responsable des bénévoles",
  editor: "Rédacteur",
  partner: "Partenaire",
  volunteer: "Bénévole",
} as const;
export type Role = keyof typeof ROLES;
export const isRole = (s: string): s is Role => Object.hasOwn(ROLES, s);

export type Permission =
  | "donations.view" | "donations.manage" | "donations.verify"
  | "books.view" | "books.write" | "expenses.write" | "expenses.approve" | "expenses.pay"
  | "projects.manage" | "methods.manage" | "settings.manage" | "users.manage" | "audit.view" | "missions.manage" | "reports.publish" | "reports.read" | "comments.manage" | "newsletter.manage"
  | "years.manage" | "content.write"
  | "approvals.propose" | "approvals.submit" | "approvals.confirm" | "approvals.validate";

const GRANTS: Record<Role, Permission[] | "all"> = {
  super_admin: "all",
  finance: ["donations.view", "donations.manage", "donations.verify", "books.view", "books.write", "years.manage", "expenses.write", "expenses.approve", "expenses.pay", "projects.manage", "methods.manage", "audit.view", "reports.publish", "reports.read", "approvals.propose", "approvals.submit"],
  president: ["donations.view", "books.view", "audit.view", "reports.read", "content.write", "approvals.propose", "approvals.confirm"],
  donations: ["donations.view", "donations.manage", "approvals.propose"],
  accountant: ["books.view", "books.write", "expenses.write", "reports.publish", "reports.read", "approvals.propose"],
  volunteers: ["missions.manage", "comments.manage", "content.write"],
  editor: ["content.write"],
  partner: [],
  volunteer: [],
};

export type User = { id: number; email: string; name: string; role: Role; can_verify: boolean; phone: string; country: string; city: string; approved: boolean; verified: boolean; twofa: boolean; /** Exceptions personnelles aux accès du groupe. */ access: { [k in "videos" | "missions" | "activity" | "finance"]?: boolean } };

/** Un responsable des dons ne vérifie que si ce droit lui est donné nommément. */
export function can(user: Pick<User, "role" | "can_verify">, permission: Permission): boolean {
  const grants = GRANTS[user.role];
  // Le super administrateur valide en dernier : il ne peut ni soumettre ni confirmer à la place des autres.
  if (grants === "all") return permission !== "approvals.submit" && permission !== "approvals.confirm";
  return grants.includes(permission) || (permission === "donations.verify" && user.role === "donations" && user.can_verify);
}
export const isStaff = (user: Pick<User, "role">) => user.role !== "partner" && user.role !== "volunteer";
