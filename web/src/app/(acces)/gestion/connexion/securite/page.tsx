import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { logout } from "@/app/[lang]/(site)/connexion/actions";
import { ActionForm } from "@/components/dons/action-form";
import { Security } from "@/components/espace/security";
import { getUser } from "@/lib/auth";
import { isStaff } from "@/lib/permissions";

export const metadata: Metadata = { title: "Protéger votre compte" };
/** Passage obligé de l'équipe : aucun droit avant la double authentification. */
export default async function Page() {
  const user = await getUser();
  if (!user) redirect("/gestion/connexion");
  if (!isStaff(user)) redirect("/espace");
  if (user.twofa) redirect("/gestion");
  return (
    <>
      <h1>Protéger votre compte</h1><p>{user.name}, cette étape se fait une seule fois. Elle est obligatoire pour ouvrir l&apos;administration.</p>
      <Security user={user} />
      <p>Codes de secours notés ? <a href="/gestion">Entrer dans l&apos;administration</a></p>
      <ActionForm action={logout.bind(null, true)} submit="Me déconnecter" className="" button="btn btn-outline btn-sm" />
    </>
  );
}
