import type { Metadata } from "next";
import { DonationForm } from "@/components/dons/donation-form";
import { listProjects } from "@/lib/accounting";
import { requirePermission } from "@/lib/auth";
import { getCurrencies, getSetting } from "@/lib/settings";
import { addIntention } from "../../actions";

export const metadata: Metadata = { title: "Nouvelle intention" };
export default async function Page() {
  await requirePermission("donations.manage");
  const [currencies, projects, { suggested }] = await Promise.all([getCurrencies(), listProjects("status = 'active'"), getSetting("donation")]);
  return <><h1>Ajouter une intention de don</h1><p>Pour un don annoncé par téléphone, WhatsApp ou de main à main. Il sera compté seulement après vérification.</p><div className="panel narrow-2"><DonationForm action={addIntention} currencies={currencies} projects={projects.map(({ id, name }) => ({ id, name }))} suggested={suggested} byStaff /></div></>;
}
