import type { Metadata } from "next";
import { ActionForm } from "@/components/dons/action-form";
import { Badge, Check, Field, Select } from "@/components/dons/fields";
import { StayOpen } from "@/components/gestion/stay-open";
import { Filters } from "@/components/gestion/kit";
import { day, Facts, PER_PAGE, pageOf, Pages, text, type Search } from "@/components/gestion/ui";
import { ACCESS, ACCESS_KEYS, MEMBER_ROLES, memberAccess, type MemberRole } from "@/lib/access-rules";
import { requirePermission } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { ROLES, type User } from "@/lib/permissions";
import { getSetting } from "@/lib/settings";
import { memberCounts } from "@/lib/stats";
import { saveAccess, saveMember, saveStudent } from "../member-actions";

export const metadata: Metadata = { title: "Membres et accès" };
const GROUPS = Object.entries(MEMBER_ROLES) as [MemberRole, string][];
const COLUMNS: [MemberRole | "pending", string][] = [...GROUPS, ["pending", "Avant validation"]];
type Row = User & { active: boolean; about: string; created_at: Date };
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  await requirePermission("users.manage");
  const p = await searchParams, page = pageOf(p), state = text(p, "etat"), students = state === "etudiants", args = [text(p, "q").replace(/[\\%_]/g, "\\$&"), state];
  // Sans filtre, tout le monde est là, étudiants compris : une inscription ne doit jamais passer inaperçue.
  const where = `where role in ${students ? "('student')" : state === "a-valider" || state === "valides" ? "('partner','volunteer')" : "('partner','volunteer','student')"} and ($2::text <> 'a-confirmer' or active and email_verified_at is null) and ($1::text = '' or concat_ws(' ', name, email, phone) ilike '%' || $1 || '%') and ($2::text not in ('a-valider','valides') or active and (approved_at is null) = ($2 = 'a-valider'))`;
  const [setting, rows, count, sum] = await Promise.all([
    getSetting("access"), q<Row>(`select id, name, email, phone, city, country, role, can_verify, active, approved_at is not null approved, email_verified_at is not null verified, access, about, created_at from users ${where} order by (active and case when role = 'student' then email_verified_at is null else approved_at is null end) desc, id desc limit ${PER_PAGE} offset ${(page - 1) * PER_PAGE}`, args), one<{ n: number }>(`select count(*)::int n from users ${where}`, args), memberCounts(),
  ]);
  return (
    <><h1>Membres et accès</h1>
      <section className="panel"><h2>Ce que voit chaque groupe</h2><p>Ces choix s&apos;appliquent à tout le groupe. Vous pouvez faire une exception pour une personne, plus bas.</p><p>Un espace s&apos;ouvre quand l&apos;e-mail est confirmé et que vous avez validé le compte. « Avant validation » : ce qu&apos;une personne peut déjà voir en attendant.</p>
        <ActionForm action={saveAccess} submit="Enregistrer les accès"><div className="table" role="region" tabIndex={0} aria-label="Accès par groupe"><table>
          <thead><tr><th scope="col">Information</th>{COLUMNS.map(([r, label]) => <th key={r} scope="col">{label}</th>)}</tr></thead>
          <tbody>{ACCESS_KEYS.map((k) => <tr key={k}><td>{ACCESS[k]}</td>{COLUMNS.map(([r, label]) => <td key={r}><Check name={`${r}_${k}`} defaultChecked={setting[r][k]} label={<span className="sr">{ACCESS[k]} pour : {label}</span>} /></td>)}</tr>)}</tbody>
        </table></div></ActionForm></section>
      <h2>Les membres et les étudiants</h2>
      <p>{sum.total} comptes actifs : {sum.students} étudiant(s), {sum.members} bénévole(s) et partenaire(s). <strong>{sum.unconfirmed} avec un e-mail pas encore confirmé, {sum.waiting} à valider.</strong></p>
      <Filters action="/gestion/acces"><Field label="Rechercher" name="q" type="search" defaultValue={text(p, "q")} /><Select label="État" name="etat" empty="Tous" options={[["a-valider", "À valider"], ["valides", "Validés"], ["etudiants", "Étudiants"], ["a-confirmer", "E-mail à confirmer"]]} defaultValue={state} /><button className="btn btn-outline btn-sm">Rechercher</button></Filters>
      {!rows.length && <p className="panel meta">Aucun compte ne correspond.</p>}
      {students && <p className="note note-warn">Un étudiant n&apos;attend pas votre accord : son adresse e-mail confirmée suffit, avec l&apos;accord d&apos;un parent avant 18 ans.</p>}
      {rows.map((u) => {
        if (u.role === "student") return <section key={u.id} className="panel"><div className="head"><h3>{u.name}</h3><span><Badge status="submitted">{ROLES[u.role]}</Badge> <Badge status={!u.active ? "cancelled" : u.verified ? "verified" : "pending"}>{!u.active ? "Désactivé" : u.verified ? "E-mail confirmé" : "E-mail à confirmer"}</Badge></span></div>
          <Facts rows={[["E-mail", u.email], ["Téléphone", u.phone], ["Ville", u.city], ["Inscrit le", day(u.created_at)]]} />
          <StayOpen title="Régler ce compte" open={!u.verified && u.active}><ActionForm action={saveStudent.bind(null, u.id)} submit="Enregistrer" button="btn btn-green btn-sm">{!u.verified && <Check name="verified" label="E-mail confirmé par l'équipe : la personne m'a répondu depuis cette adresse" />}<Check name="active" defaultChecked={u.active} label="Compte actif" /></ActionForm></StayOpen></section>;
        const access = memberAccess(u, setting), sees = ACCESS_KEYS.filter((k) => access[k]).map((k) => ACCESS[k]).join(", ");
        return <section key={u.id} className="panel"><div className="head"><h3>{u.name}</h3><span><Badge status="submitted">{ROLES[u.role]}</Badge> <Badge status={!u.active ? "cancelled" : u.approved ? "verified" : "pending"}>{!u.active ? "Désactivé" : u.approved ? "Validé" : "À valider"}</Badge></span></div>
          <Facts rows={[["E-mail", `${u.email} (${u.verified ? "confirmé" : "pas encore confirmé"})`], ["Téléphone", u.phone], ["Ville", [u.city, u.country].filter(Boolean).join(", ")], ["Présentation", u.about], ["Inscrit le", day(u.created_at)], ["Voit actuellement", u.active && (sees || "Rien pour le moment")]]} />
          <StayOpen title="Régler ce compte" open={!u.approved && u.active}><ActionForm action={saveMember.bind(null, u.id)} submit="Enregistrer" button="btn btn-green btn-sm">
            <Check name="approved" defaultChecked={u.approved} label="Compte validé : je connais cette personne, ou je l'ai contactée" />{!u.verified && <Check name="verified" label="E-mail confirmé par l'équipe : la personne m'a répondu depuis cette adresse" />}<Check name="active" defaultChecked={u.active} label="Compte actif" />
            <div className="two"><Select label="Groupe" name="role" options={GROUPS} defaultValue={u.role} />{ACCESS_KEYS.map((k) => <Select key={k} label={ACCESS[k]} name={k} options={[["group", "Comme son groupe"], ["yes", "Oui"], ["no", "Non"]]} defaultValue={u.access[k] === undefined ? "group" : u.access[k] ? "yes" : "no"} />)}</div>
          </ActionForm></StayOpen></section>;
      })}
      <Pages path="/gestion/acces" params={p} page={page} total={count!.n} /></>
  );
}
