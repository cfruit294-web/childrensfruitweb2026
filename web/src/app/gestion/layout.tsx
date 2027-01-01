import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { Document } from "@/components/document";
import { ActionForm } from "@/components/dons/action-form";
import { Shell, type NavGroup, type NavLink } from "@/components/gestion/shell";
import { stamp } from "@/components/gestion/ui";
import type { IconName } from "@/components/video/icon";
import { waitingFor } from "@/lib/approvals";
import { requireUser } from "@/lib/auth";
import { certificatesWaiting } from "@/lib/certificates";
import { one, q } from "@/lib/db";
import { flushMail } from "@/lib/notify";
import { SITE_URL } from "@/lib/site";
import { can, isStaff, ROLES, type Permission } from "@/lib/permissions";
import { logout } from "../[lang]/(site)/connexion/actions";
import { markStaffRead, openNote } from "./actions";
import "./admin.css";

export const viewport: Viewport = { themeColor: "#ffffff" };
export const metadata: Metadata = { metadataBase: new URL(SITE_URL), title: { default: "Gestion", template: "%s — Gestion Children's Fruit" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type Count = "notes" | "signatures" | "proofs" | "members" | "reported" | "contents" | "certificates";
type Item = [href: string, label: string, needs: Permission | Permission[] | null, badge?: Count];
const MENU: [string, IconName, Item[]][] = [
  ["Vue d'ensemble", "home", [["/gestion", "Tableau de bord", null], ["/gestion/analyses", "Analyses", ["donations.view", "books.view"]], ["/gestion/activite", "Activité récente", null]]],
  ["Dons", "gift", [["/gestion/dons", "Tous les dons", "donations.view"], ["/gestion/dons?etat=pending", "Intentions en attente", "donations.view"], ["/gestion/dons?etat=proof_submitted", "Preuves à vérifier", "donations.view", "proofs"], ["/gestion/dons?etat=verified", "Dons vérifiés", "donations.view"], ["/gestion/decharges", "Décharges", "donations.view"], ["/gestion/moyens-paiement", "Moyens de paiement", "methods.manage"]]],
  ["Donateurs et partenaires", "hands", [["/gestion/donateurs", "Tous", "donations.view"], ["/gestion/donateurs?type=individual", "Particuliers", "donations.view"], ["/gestion/donateurs?type=organisations", "Organisations", "donations.view"], ["/gestion/rapports?type=partenaires", "Contributions", "books.view"]]],
  ["Projets", "heart", [["/gestion/projets", "Tous les projets", "books.view"], ["/gestion/projets?etat=active", "Projets actifs", "books.view"], ["/gestion/projets?etat=closed", "Projets terminés", "books.view"], ["/gestion/budgets", "Budgets", "books.view"]]],
  ["Comptabilité", "wallet", [["/gestion/finances", "Vue financière", "books.view"], ["/gestion/exercices", "Exercices et bilan", "books.view"], ["/gestion/validations", "Validations", "books.view", "signatures"], ["/gestion/recettes", "Recettes", "books.view"], ["/gestion/depenses", "Dépenses", "books.view"], ["/gestion/tresorerie", "Trésorerie", "books.view"], ["/gestion/journal", "Journal", "books.view"], ["/gestion/rapports?type=grand-livre", "Grand livre", "books.view"], ["/gestion/comptes", "Plan comptable", "books.view"], ["/gestion/rapports", "Rapports financiers", "books.view"]]],
  ["Membres et missions", "youth", [["/gestion/missions", "Missions des bénévoles", "missions.manage"], ["/gestion/acces", "Membres et accès", "users.manage"], ["/gestion/acces?etat=a-valider", "Demandes à valider", "users.manage", "members"], ["/gestion/publications", "Rapports publiés", "reports.publish"]]],
  ["Site et contenus", "film", [["/gestion/contenus", "Articles et posts", "content.write", "contents"], ["/gestion/contenus?type=videos", "Vidéos du site", "content.write"], ["/gestion/commentaires", "Commentaires", "comments.manage", "reported"]]],
  ["Formations", "book", [["/gestion/formations", "Toutes les formations", "courses.manage"], ["/gestion/formations/etudiants", "Étudiants et résultats", "courses.manage"], ["/gestion/formations/categories", "Catégories", "courses.manage"], ["/gestion/certificats", "Certificats", "certificates.view", "certificates"], ["/gestion/certificats/signatures", "Signatures des certificats", "certificates.view"], ["/gestion/certificats/modele", "Modèle du certificat", "settings.manage"]]],
  ["Communication", "mail", [["/gestion/notifications", "Notifications", null, "notes"], ["/gestion/newsletter", "Newsletter", "newsletter.manage"]]],
  ["Administration", "shield", [["/gestion/utilisateurs", "Équipe et rôles", "users.manage"], ["/gestion/parametres", "Paramètres", "settings.manage"], ["/gestion/audit", "Historique des actions", "audit.view"], ["/gestion/systeme", "État et sécurité", "settings.manage"]]],
];
const QUICK: [string, string, Permission][] = [["/gestion/contenus/nouveau?type=article", "Écrire un article", "content.write"], ["/gestion/contenus/nouveau?type=post", "Écrire un post", "content.write"], ["/gestion/dons/nouveau", "Ajouter une intention de don", "donations.manage"], ["/gestion/recettes", "Enregistrer une recette", "books.write"], ["/gestion/depenses", "Ajouter une dépense", "expenses.write"], ["/gestion/publications", "Préparer un rapport", "reports.publish"], ["/gestion/missions", "Créer une mission", "missions.manage"], ["/gestion/utilisateurs", "Inviter un membre", "users.manage"]];

export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (!isStaff(user)) redirect("/espace");
  after(flushMail); // reprend tout seul un e-mail en attente ou en échec
  const [count, signatures, certificates, latest, jar] = await Promise.all([
    one<Record<Exclude<Count, "signatures" | "certificates">, number>>(`select (select count(*) from notifications where user_id = $1 and not for_donor and read_at is null)::int notes, (select count(*) from donations where status = 'proof_submitted')::int proofs,
      (select count(*) from users where role in ('partner','volunteer') and active and approved_at is null)::int members, (select count(distinct r.comment_id) from comment_reports r join comments c on c.id = r.comment_id where c.hidden_at is null)::int reported,
      (select count(*) from contents where state = 'submitted' and submitted_by <> $1)::int contents`, [user.id]),
    can(user, "books.view") ? waitingFor(user) : 0,
    certificatesWaiting(can(user, "certificates.found"), can(user, "certificates.preside"), user.id),
    q<{ id: number; title: string; body: string; link: string; created_at: Date; read_at: Date | null }>("select id, title, body, link, created_at, read_at from notifications where user_id = $1 and not for_donor order by id desc limit 6", [user.id]),
    cookies(),
  ]);
  const badges: Record<Count, number> = { ...count!, signatures, certificates };
  const allowed = (needs: Item[2]) => needs === null || (Array.isArray(needs) ? needs : [needs]).some((p) => can(user, p));
  // Seuls les liens autorisés partent vers le navigateur. Chaque page revérifie le droit.
  const groups: NavGroup[] = MENU.map(([title, icon, items]) => ({ title, icon, links: items.filter((i) => allowed(i[2])).map(([href, label, , badge]): NavLink => ({ href, label, badge: badge && badges[badge] })) })).filter((g) => g.links.length);
  return (
    <Document lang="fr"><Shell groups={groups} theme={jar.get("cf_theme")?.value === "dark" ? "dark" : "light"} mini={jar.get("cf_nav")?.value === "mini"} unread={badges.notes} name={user.name} role={ROLES[user.role]}
      quick={QUICK.filter((l) => can(user, l[2])).map(([href, label]) => ({ href, label }))}
      notes={<><p className="a-pop-title">Notifications</p>{latest.length ? <ul>{latest.map((n) => <li key={n.id}><form action={openNote.bind(null, n.id)}><button>{n.read_at ? n.title : <strong>{n.title}</strong>}<small>{n.body.slice(0, 90)}</small><small>{stamp(n.created_at)}</small></button></form></li>)}<li><Link href="/gestion/notifications">Tout voir</Link></li></ul> : <p className="a-pop-title"><small>Aucune notification.</small></p>}{badges.notes > 0 && <ActionForm action={markStaffRead} submit="Tout marquer comme lu" className="" button="btn btn-outline btn-sm" />}</>}
      account={<><ul><li><Link href="/gestion/profil">Mon profil et ma sécurité</Link></li><li><Link href="/">Voir le site public</Link></li></ul><ActionForm action={logout.bind(null, true)} submit="Me déconnecter" className="" button="btn btn-outline btn-sm" /></>}>
      {children}
    </Shell></Document>
  );
}
