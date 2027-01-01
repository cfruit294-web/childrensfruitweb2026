import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { adminCountries, throughCloudflare, visitorCountry } from "@/lib/place";
import { ActionForm } from "@/components/dons/action-form";
import { Badge } from "@/components/dons/fields";
import { Card } from "@/components/gestion/kit";
import { DataTable, stamp } from "@/components/gestion/ui";
import { requirePermission } from "@/lib/auth";
import { sizeText } from "@/lib/course-types";
import { one, q } from "@/lib/db";
import { storageUse } from "@/lib/media";
import { mailReady } from "@/lib/notify";
import { FUNCTIONS, FUNCTIONS_SQL, ROLES, SIGNERS, STAFF_SQL, type Fn, type Role } from "@/lib/permissions";
import { storageReady } from "@/lib/storage";
import { getChannel } from "@/lib/youtube";
import { testMail, testStorage } from "../actions";

export const metadata: Metadata = { title: "État et sécurité" };
type Member = { id: number; name: string; role: Role; twofa: boolean; last_login_at: Date | null; sessions: number; functions: Fn[] };
/** Aucune clé ni adresse de serveur ici : seulement « réglé » ou « à régler ». */
const names = new Intl.DisplayNames("fr", { type: "region" }), countryName = (c: string) => names.of(c) ?? c;
export default async function Page() {
  await requirePermission("settings.manage");
  const [db, team, videos, files] = await Promise.all([
    one<{ version: string; last: string; applied: Date; failed: number; waiting: number; locked: number; backup: Date | null }>(`select current_setting('server_version') as version, (select max(name) from schema_migrations) as last, (select max(applied_at) from schema_migrations) applied,
      (select count(*) from notifications where email_status = 'failed')::int failed, (select count(*) from notifications where email_status = 'pending')::int waiting, (select count(*) from closed_periods)::int locked, (select max(created_at) from audit_logs where record_type = 'backup') backup`),
    q<Member>(`select u.id, u.name, u.role, u.totp_enabled_at is not null twofa, u.last_login_at, (select count(*) from sessions s where s.user_id = u.id and s.expires_at > now() and s.seen_at > now() - interval '1 hour')::int sessions, ${FUNCTIONS_SQL} from users u where u.active and u.role in ${STAFF_SQL} order by u.id`),
    getChannel().then((c) => c.videos.length, () => null),
    storageUse(),
  ]);
  const s = db!, missing = SIGNERS.filter((f) => !team.some((u) => u.functions.includes(f))), open = team.filter((u) => !u.twofa).length;
  const h = await headers(), countries = adminCountries(), here = visitorCountry(h), behind = throughCloudflare(h);
  const checks: [string, boolean, string, string][] = [
    ["Base de données", true, "Connectée", `PostgreSQL ${s.version}, dernière mise à jour ${s.last}, le ${stamp(s.applied)}`],
    ["E-mails", mailReady() && !s.failed, !mailReady() ? "À régler" : s.failed ? `${s.failed} échec(s)` : "Réglés", mailReady() ? `${s.waiting} message(s) en attente d'envoi` : "Aucun e-mail ne part tant que l'adresse d'envoi n'est pas réglée sur le serveur."],
    ["Vidéos YouTube", videos !== null, videos !== null ? "Connecté" : "Ne répond pas", videos !== null ? `${videos} vidéos lues sur la chaîne` : "Vérifiez la clé YouTube sur le serveur."],
    ["Stockage des vidéos et des PDF", storageReady(), storageReady() ? "Réglé" : "À régler", storageReady() ? `${files.n} fichier(s), ${files.size ? sizeText(files.size) : "0 Ko"}. Cloudflare R2 offre 10 Go par mois.` : "Sans Cloudflare R2, les leçons acceptent les vidéos YouTube et les textes, mais pas les MP4 ni les PDF."],
    ["Double authentification de l'équipe", !open, open ? `${open} sans protection` : "Active pour tous", "Un code du téléphone, en plus du mot de passe."],
    ["Pays autorisés pour l'administration", Boolean(countries?.length), countries?.length ? countries.map(countryName).join(", ") : "Aucune limite", `${countries?.length ? "Partout ailleurs, l'administration ne répond pas." : "L'administration s'ouvre depuis tous les pays."} Votre pays : ${here ? countryName(here) : "inconnu en local"}.`],
    ["Cloudflare", behind, behind ? "Actif" : "Pas encore", behind ? "Le site est protégé derrière Cloudflare." : "Vercel protège déjà le site contre les attaques DDoS. Cloudflare s'ajoute quand le domaine y est relié."],
    ["Trois signatures de la comptabilité", !missing.length, missing.length ? "Fonction manquante" : "Complètes", missing.length ? `Personne n'a la fonction : ${missing.map((f) => FUNCTIONS[f]).join(", ")}. Aucune opération ne peut aller jusqu'au bout.` : SIGNERS.map((f) => `${FUNCTIONS[f]} : ${team.find((u) => u.functions.includes(f))!.name}`).join(", ") + "."],
    ["Copie des données", Boolean(s.backup), s.backup ? `Le ${stamp(s.backup)}` : "Jamais téléchargée", "Copie à garder hors du site. Elle se télécharge dans les paramètres."],
  ];
  return (
    <><h1>État et sécurité</h1>
      <Card title="Ce qui fait marcher le site" aside={<Link className="btn btn-outline btn-sm" href="/gestion/parametres">Paramètres</Link>}><ul className="a-checks">{checks.map(([name, ok, state, detail]) => <li key={name}><div><strong>{name}</strong><small>{detail}</small></div><Badge status={ok ? "verified" : "pending"}>{state}</Badge></li>)}</ul>{mailReady() && <ActionForm action={testMail} submit="M'envoyer un e-mail d'essai" className="" button="btn btn-outline btn-sm" />}{storageReady() && <ActionForm action={testStorage} submit="Essayer le stockage" className="" button="btn btn-outline btn-sm" />}</Card>
      <Card title="Équipe" aside={<Link className="btn btn-outline btn-sm" href="/gestion/utilisateurs">Équipe et rôles</Link>}><DataTable label="Sécurité de l'équipe" empty="Aucun compte." head={["Nom", "Rôle", "Double authentification", "Dernière connexion", "Appareils connectés"]} rows={team.map((u) => ({ key: u.id, cells: [u.name, ROLES[u.role], <Badge key="b" status={u.twofa ? "verified" : "pending"}>{u.twofa ? "Active" : "Pas activée"}</Badge>, u.last_login_at ? stamp(u.last_login_at) : "Jamais", u.sessions] }))} /></Card>
      <p className="meta">{s.locked} mois comptable(s) clôturé(s). Le détail des actions est dans <Link href="/gestion/audit">l&apos;historique</Link>.</p></>
  );
}
