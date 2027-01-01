export const ROLES = {
  super_admin: "Super administrateur",
  president: "Vice-président",
  finance: "Responsable comptable",
  donations: "Responsable des dons",
  accountant: "Comptable",
  volunteers: "Responsable des bénévoles",
  editor: "Rédacteur",
  team: "Membre de l'équipe",
  partner: "Partenaire",
  volunteer: "Bénévole",
  student: "Étudiant",
} as const;
export type Role = keyof typeof ROLES;
export const isRole = (s: string): s is Role => Object.hasOwn(ROLES, s);

/** Seule définition de l'équipe. Un rôle absent de cette liste n'ouvre jamais la gestion. La base a la même : staff_role(). */
export const STAFF: readonly Role[] = ["super_admin", "president", "finance", "donations", "accountant", "volunteers", "editor", "team"];
/** À écrire dans une requête : role in ${STAFF_SQL}. */
export const STAFF_SQL = `(${STAFF.map((r) => `'${r}'`).join(",")})`;

/** Fonctions institutionnelles : elles s'ajoutent au rôle d'un membre de l'équipe. */
export const FUNCTIONS = {
  founder: "Fondateur",
  vice_president: "Vice-président",
  accounting: "Responsable de la comptabilité",
  child_protection: "Protection de l'enfance",
  administrator: "Administrateur signataire",
  courses: "Responsable des formations",
} as const;
/** Les trois signatures de la comptabilité, dans l'ordre. La base a la même liste : guard_approval(). */
export const SIGNERS = ["accounting", "vice_president", "founder"] as const satisfies readonly (keyof typeof FUNCTIONS)[];
export type Fn = keyof typeof FUNCTIONS;
export const isFn = (s: string): s is Fn => Object.hasOwn(FUNCTIONS, s);
/** Les fonctions actives de la personne « u » d'une requête. */
export const FUNCTIONS_SQL = "array(select f.function from user_functions f where f.user_id = u.id and f.revoked_at is null order by f.function) functions";

export type Permission =
  | "donations.view" | "donations.manage" | "donations.verify"
  | "books.view" | "books.write" | "expenses.write" | "expenses.approve" | "expenses.pay"
  | "projects.manage" | "methods.manage" | "settings.manage" | "users.manage" | "audit.view" | "missions.manage" | "reports.publish" | "reports.read" | "comments.manage" | "newsletter.manage"
  | "years.manage" | "content.write"
  | "approvals.propose" | "approvals.submit" | "approvals.confirm" | "approvals.validate"
  | "courses.manage" | "certificates.view" | "certificates.found" | "certificates.preside" | "certificates.revoke" | "certificates.sign";

const GRANTS: Record<Role, Permission[] | "all"> = {
  super_admin: "all",
  finance: ["donations.view", "donations.manage", "donations.verify", "books.view", "books.write", "years.manage", "expenses.write", "expenses.approve", "expenses.pay", "projects.manage", "methods.manage", "audit.view", "reports.publish", "reports.read", "approvals.propose"],
  president: ["donations.view", "books.view", "audit.view", "reports.read", "content.write", "approvals.propose", "certificates.view", "certificates.preside", "certificates.revoke"],
  donations: ["donations.view", "donations.manage", "approvals.propose"],
  accountant: ["books.view", "books.write", "expenses.write", "reports.publish", "reports.read", "approvals.propose"],
  volunteers: ["missions.manage", "comments.manage", "content.write"],
  editor: ["content.write"],
  team: [],
  partner: [],
  volunteer: [],
  student: [],
};
/** Pour juger une opération, il faut voir les comptes et les dons. */
const READS: Permission[] = ["donations.view", "books.view", "reports.read", "approvals.propose"];
const FUNCTION_GRANTS: Record<Fn, Permission[]> = {
  founder: [...READS, "approvals.validate", "certificates.view", "certificates.found", "certificates.revoke", "certificates.sign"],
  vice_president: [...READS, "approvals.confirm", "certificates.view", "certificates.preside", "certificates.revoke"],
  accounting: [...READS, "approvals.submit"],
  child_protection: ["certificates.view", "certificates.sign"],
  administrator: ["certificates.view", "certificates.sign"],
  courses: ["courses.manage", "certificates.view"],
};
/** Ce que le super administrateur ne peut pas faire à la place des autres. */
const PERSONAL: readonly Permission[] = ["approvals.submit", "approvals.confirm", "approvals.validate", "certificates.found", "certificates.preside", "certificates.revoke", "certificates.sign"];

export type User = { id: number; email: string; name: string; role: Role; can_verify: boolean; phone: string; country: string; city: string; approved: boolean; verified: boolean; twofa: boolean; /** Langue des messages. */ lang?: "fr" | "en"; functions?: Fn[]; /** Exceptions personnelles aux accès du groupe. */ access: { [k in "videos" | "missions" | "activity" | "finance"]?: boolean } };

/** Un responsable des dons ne vérifie que si ce droit lui est donné nommément. */
export function can(user: Pick<User, "role" | "can_verify" | "functions"> & { twofa?: boolean }, permission: Permission): boolean {
  if (needsTwofa(user)) return false;
  if (isStaff(user) && user.functions?.some((f) => FUNCTION_GRANTS[f]?.includes(permission))) return true;
  const grants = GRANTS[user.role];
  if (grants === "all") return !PERSONAL.includes(permission);
  return grants.includes(permission) || (permission === "donations.verify" && user.role === "donations" && user.can_verify);
}
export const isStaff = (user: Pick<User, "role">) => STAFF.includes(user.role);
/** L'équipe n'a aucun droit tant que la double authentification n'est pas active. Une liste de personnes lue sans `twofa` n'est pas une session : elle n'est pas concernée. */
export const needsTwofa = (user: Pick<User, "role"> & { twofa?: boolean }) => user.twofa === false && isStaff(user);
