import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/dons/action-form";
import { SubNav } from "@/components/dons/sub-nav";
import { Menu } from "@/components/gestion/menu";
import { Header } from "@/components/header";
import { waitingFor } from "@/lib/approvals";
import { requireUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { can, isStaff, ROLES, type Permission } from "@/lib/permissions";
import { logout } from "../(site)/connexion/actions";

export const metadata: Metadata = { title: { default: "Gestion", template: "%s — Gestion Children's Fruit" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const MENU: [string, [string, string, Permission | null][]][] = [
  ["Suivi", [["/gestion", "Tableau de bord", null], ["/gestion/notifications", "Notifications", null], ["/gestion/commentaires", "Commentaires", "comments.manage"], ["/gestion/newsletter", "Newsletter", "newsletter.manage"]]],
  ["Dons", [["/gestion/dons", "Dons", "donations.view"], ["/gestion/donateurs", "Donateurs", "donations.view"], ["/gestion/moyens-paiement", "Moyens de paiement", "methods.manage"]]],
  ["Bénévoles et partenaires", [["/gestion/missions", "Missions", "missions.manage"], ["/gestion/publications", "Rapports publiés", "reports.publish"], ["/gestion/acces", "Membres et accès", "users.manage"]]],
  ["Comptabilité", [["/gestion/validations", "Validations", "books.view"], ["/gestion/recettes", "Recettes", "books.view"], ["/gestion/depenses", "Dépenses", "books.view"], ["/gestion/projets", "Projets et fonds", "books.view"], ["/gestion/tresorerie", "Trésorerie", "books.view"], ["/gestion/journal", "Journal", "books.view"], ["/gestion/comptes", "Plan comptable", "books.view"], ["/gestion/rapports", "Rapports", "books.view"]]],
  ["Administration", [["/gestion/utilisateurs", "Équipe", "users.manage"], ["/gestion/parametres", "Paramètres", "settings.manage"], ["/gestion/audit", "Historique des actions", "audit.view"]]],
];

export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (!isStaff(user)) redirect("/espace");
  const [{ n }] = await q<{ n: number }>("select count(*)::int n from notifications where user_id = $1 and not for_donor and read_at is null", [user.id]);
  const todo = can(user, "books.view") ? await waitingFor(user) : 0;
  const groups = MENU.map(([title, links]) => [title, links.filter((l) => !l[2] || can(user, l[2])).map(([href, text]) => [href, href.endsWith("notifications") && n ? `${text} (${n})` : href.endsWith("validations") && todo ? `${text} (${todo})` : text] as [string, string])] as const).filter((g) => g[1].length);
  return (
    <>
      <Header />
      <div className="don g-shell">
        <aside className="g-side">
          <p><strong>{user.name}</strong><br /><span className="meta">{ROLES[user.role]}</span></p>
          <Menu>{groups.map(([title, links]) => <div key={title}><h2>{title}</h2><SubNav label={title} root="/gestion" links={links} /></div>)}</Menu>
          <ActionForm action={logout} submit="Me déconnecter" className="" button="btn btn-outline btn-sm" />
        </aside>
        <main id="contenu" className="g-main">{children}</main>
      </div>
    </>
  );
}
