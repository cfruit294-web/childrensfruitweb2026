import type { Metadata } from "next";
import { ActionForm } from "@/components/dons/action-form";
import { Badge, Check, entries, Field, Select } from "@/components/dons/fields";
import { DataTable, Fold, stamp } from "@/components/gestion/ui";
import { requirePermission } from "@/lib/auth";
import { q } from "@/lib/db";
import { ROLES, type Role } from "@/lib/permissions";
import { dropTwofa, inviteUser, resetUser, updateUser } from "../actions";

export const metadata: Metadata = { title: "Équipe" };
const RIGHTS: [Role, string][] = [["super_admin", "valide en dernier les opérations comptables ; équipe et réglages"], ["president", "confirme les opérations comptables ; lit les comptes, les rapports et l'historique ; articles, posts et vidéos"], ["finance", "soumet les opérations comptables ; dons, vérification et paiement des dépenses validées"], ["donations", "suivi des dons ; vérification seulement si vous cochez la case"], ["accountant", "prépare les opérations comptables et les rapports, sans accès aux coordonnées des donateurs"], ["volunteers", "missions des bénévoles, modération des commentaires ; articles, posts et vidéos"], ["editor", "articles, posts et vidéos du site, sans accès aux dons ni aux comptes"], ["partner", "son espace : vidéos, missions, rapports et ses propres dons"], ["volunteer", "son espace : vidéos et missions"]];
export default async function Page() {
  await requirePermission("users.manage");
  const users = await q<{ id: number; name: string; email: string; role: Role; can_verify: boolean; active: boolean; twofa: boolean; last_login_at: Date | null }>("select id, name, email, role, can_verify, active, last_login_at, totp_enabled_at is not null twofa from users order by role in ('partner','volunteer'), id limit 500");
  return (
    <><h1>Équipe</h1><p>Pour valider les bénévoles et les partenaires, ouvrez « Membres et accès ».</p>
      <Fold title="Inviter un membre"><ActionForm action={inviteUser} submit="Créer l'invitation"><div className="two"><Field label="Nom" name="name" required maxLength={120} /><Field label="E-mail" name="email" type="email" required /><Select label="Rôle" name="role" options={entries(ROLES)} defaultValue="donations" /></div><Check name="can_verify" label="Autoriser ce responsable des dons à vérifier les dons" /></ActionForm></Fold>
      <Fold title="Ce que permet chaque rôle"><ul>{RIGHTS.map(([r, t]) => <li key={r}><strong>{ROLES[r]}</strong> : {t}.</li>)}</ul></Fold>
      <DataTable label="Comptes" empty="Aucun compte." head={["Nom", "Rôle", "État", "Double authentification", "Dernière connexion", ""]} rows={users.map((u) => ({ key: u.id, cells: [<>{u.name}<small>{u.email}</small></>, <>{ROLES[u.role]}{u.can_verify && u.role === "donations" && <small>peut vérifier</small>}</>, <Badge key="b" status={u.active ? "verified" : "cancelled"}>{u.active ? "Actif" : "Désactivé"}</Badge>, u.twofa ? "Oui" : "Non", u.last_login_at ? stamp(u.last_login_at) : "Jamais",
        <details key="d" className="mini"><summary>Gérer</summary><ActionForm action={updateUser.bind(null, u.id)} submit="Enregistrer" button="btn btn-green btn-sm"><Select label="Rôle" name="role" options={entries(ROLES)} defaultValue={u.role} /><Check name="can_verify" label="Peut vérifier les dons" defaultChecked={u.can_verify} /><Check name="active" label="Compte actif" defaultChecked={u.active} /></ActionForm><ActionForm action={resetUser.bind(null, u.id)} submit="Lien pour un nouveau mot de passe" className="" button="btn btn-outline btn-sm" />{u.twofa && <ActionForm action={dropTwofa.bind(null, u.id)} submit="Retirer la double authentification" className="" button="btn btn-orange btn-sm" confirm="Avez-vous bien reconnu cette personne ? Son compte ne sera plus protégé que par son mot de passe." />}</details>] }))} /></>
  );
}
