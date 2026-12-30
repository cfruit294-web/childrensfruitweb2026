import type { Metadata } from "next";
import { ActionForm } from "@/components/dons/action-form";
import { SubNav } from "@/components/dons/sub-nav";
import { accessOf } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { one } from "@/lib/db";
import { isStaff, ROLES } from "@/lib/permissions";
import { logout } from "../connexion/actions";

export const metadata: Metadata = { title: "Mon espace", robots: { index: false, follow: false } };

export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await requireUser(), access = await accessOf(user);
  const gifts = user.role !== "volunteer" || Boolean(await one("select 1 from donations where user_id = $1", [user.id]));
  const links: [string, string, boolean][] = [["/espace", "Accueil", true], ["/espace/missions", "Missions", access.missions], ["/espace/videos", "Vidéos", access.videos], ["/espace/rapport-activite", "Rapport d'activité", access.activity], ["/espace/rapport-financier", "Rapport financier", access.finance], ["/espace/dons", "Mes dons", gifts], ["/espace/decharges", "Mes décharges", gifts], ["/espace/profil", "Mon profil", true], ["/gestion", "Gestion", isStaff(user)]];
  return (
    <div className="don section"><div className="container">
      <div className="e-bar">
        <p><strong>{user.name}</strong> <span className="meta">{ROLES[user.role]}</span></p>
        <ActionForm action={logout} submit="Me déconnecter" className="" button="btn btn-outline btn-sm" />
        <SubNav label="Mon espace" root="/espace" links={links.filter((l) => l[2]).map(([href, text]) => [href, text])} />
      </div>
      {children}
    </div></div>
  );
}
