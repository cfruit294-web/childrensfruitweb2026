import { reply } from "@/lib/learn-text";
import { speak } from "@/lib/lang";
import { getLang, getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import { ActionForm } from "@/components/dons/action-form";
import { SubNav } from "@/components/dons/sub-nav";
import { accessOf } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { isStaff, ROLES } from "@/lib/permissions";
import { logout } from "../connexion/actions";

export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return { title: say("Mon espace", "My account"), robots: { index: false, follow: false } };
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  const lang = await getLang(), say = speak(lang);
  const user = await requireUser(), access = await accessOf(user);
  // Les prochains messages suivent la langue de la dernière visite.
  if (user.lang !== lang) await q("update users set lang = $2 where id = $1", [user.id, lang]);
  const gifts = (user.role !== "volunteer" && user.role !== "student") || Boolean(await one("select 1 from donations where user_id = $1", [user.id]));
  const learns = user.role === "student" || Boolean(await one("select 1 from enrollments where user_id = $1", [user.id]));
  const links: [string, string, boolean][] = [["/espace", say("Accueil", "Home"), true], ["/espace/formations", say("Mes formations", "My courses"), learns], ["/espace/certificats", say("Mes certificats", "My certificates"), learns], ["/espace/missions", "Missions", access.missions], ["/espace/videos", say("Vidéos", "Videos"), access.videos], ["/espace/rapport-activite", say("Rapport d'activité", "Activity report"), access.activity], ["/espace/rapport-financier", say("Rapport financier", "Financial report"), access.finance], ["/espace/dons", say("Mes dons", "My donations"), gifts], ["/espace/decharges", say("Mes décharges", "My receipts"), gifts], ["/espace/profil", say("Mon profil", "My profile"), true], ["/gestion", say("Gestion", "Admin (in French)"), isStaff(user)]];
  return (
    <div className="don section"><div className="container">
      <div className="e-bar">
        <p><strong>{user.name}</strong> <span className="meta">{reply(lang, ROLES[user.role])}</span></p>
        <ActionForm action={logout} submit={say("Me déconnecter", "Sign out")} className="" button="btn btn-outline btn-sm" />
        <SubNav label={say("Mon espace", "My account")} root="/espace" links={links.filter((l) => l[2]).map(([href, text]) => [href, text])} />
      </div>
      {children}
    </div></div>
  );
}
