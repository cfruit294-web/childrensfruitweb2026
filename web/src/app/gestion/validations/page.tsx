import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/dons/action-form";
import { Badge, Field } from "@/components/dons/fields";
import { Facts, PER_PAGE, pageOf, Pages, stamp, type Search } from "@/components/gestion/ui";
import { APPROVAL_STATUSES, STEPS, type Approval } from "@/lib/approvals";
import { requirePermission } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { can, FUNCTIONS, SIGNERS, type Fn } from "@/lib/permissions";
import { closeRequest, signRequest } from "../actions";

export const metadata: Metadata = { title: "Validations" };
type Row = Approval & { author: string; submitter: string | null; confirmer: string | null; validator: string | null; closer: string | null };
const SQL = "select a.*, u.name author, s.name submitter, c.name confirmer, v.name validator, x.name closer from approvals a join users u on u.id = a.created_by left join users s on s.id = a.submitted_by left join users c on c.id = a.confirmed_by left join users v on v.id = a.validated_by left join users x on x.id = a.closed_by";
const COLORS = { prepared: "draft", submitted: "submitted", confirmed: "submitted", done: "verified", refused: "rejected", cancelled: "cancelled" } as const;
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requirePermission("books.view"), p = await searchParams, page = pageOf(p);
  const [open, past, count, signers] = await Promise.all([
    q<Row>(`${SQL} where a.status in ('prepared','submitted','confirmed') order by a.id limit 200`),
    q<Row>(`${SQL} where a.status in ('done','refused','cancelled') order by coalesce(a.validated_at, a.closed_at) desc, a.id desc limit ${PER_PAGE} offset ${(page - 1) * PER_PAGE}`),
    one<{ n: number }>("select count(*)::int n from approvals where status in ('done','refused','cancelled')"),
    q<{ function: Fn; name: string }>("select x.function, u.name from user_functions x join users u on u.id = x.user_id where x.revoked_at is null and u.active"),
  ]);
  const missing = SIGNERS.filter((f) => !signers.some((s) => s.function === f)), nameOf = (f: Fn) => { const s = signers.find((x) => x.function === f); return s ? ` (${s.name})` : ""; };
  const signed = (r: Row) => r.submitted_by === user.id || r.confirmed_by === user.id, mine = (r: Row) => can(user, STEPS[r.status]!.permission) && !signed(r);
  const card = (r: Row) => {
    const step = STEPS[r.status], link = r.op === "expense" || r.op === "expense_cancel" ? `/gestion/depenses/${r.args[0]}` : r.op.startsWith("donation") ? `/gestion/dons/${r.args[0]}` : r.op === "import" ? `/gestion/exercices/import/${r.id}` : r.op === "report" ? `/espace/rapports/${r.args[0]}` : "";
    return (
      <article key={r.id} className="panel"><div className="head"><h3>N° {r.id} : {r.title}</h3><Badge status={COLORS[r.status]}>{APPROVAL_STATUSES[r.status]}</Badge></div>
        <Facts rows={[...r.facts, ["Pièce", r.file_id && <a href={`/api/fichiers/${r.file_id}?voir`} target="_blank">Ouvrir la pièce</a>], ["Détail", link && <Link href={link}>Ouvrir</Link>]]} />
        <ol className="history">
          <li><strong>Préparée</strong> <span className="meta">{r.author}, {stamp(r.created_at)}</span></li>
          {r.submitted_at && <li><strong>Soumise</strong> <span className="meta">{r.submitter}, {stamp(r.submitted_at)}</span></li>}
          {r.confirmed_at && <li><strong>Confirmée par le Vice-président</strong> <span className="meta">{r.confirmer}, {stamp(r.confirmed_at)}</span></li>}
          {r.validated_at && <li><strong>Validée</strong> <span className="meta">{r.validator}, {stamp(r.validated_at)}</span> {r.result}</li>}
          {r.closed_at && <li><strong>{APPROVAL_STATUSES[r.status]}</strong> <span className="meta">{r.closer}, {stamp(r.closed_at)}</span> {r.reason}</li>}
          {step && <li>Cette étape revient {step.who}.</li>}
        </ol>
        {step && mine(r) && <ActionForm action={signRequest.bind(null, r.id, r.status)} submit={step.verb} className="" button="btn btn-green" confirm={`${step.verb} cette opération ? Votre nom sera enregistré.`} />}
        {step && (mine(r) || r.created_by === user.id || can(user, "approvals.submit")) && <details className="mini"><summary>{mine(r) ? "Refuser" : "Retirer la demande"}</summary><ActionForm action={closeRequest.bind(null, r.id, mine(r))} submit={mine(r) ? "Refuser l'opération" : "Retirer"} button="btn btn-orange btn-sm"><Field label="Motif" name="reason" required maxLength={500} /></ActionForm></details>}
      </article>
    );
  };
  const todo = open.filter(mine), others = open.filter((r) => !mine(r));
  return (
    <><h1>Validations</h1><p>La personne responsable de la comptabilité{nameOf("accounting")} soumet, le Vice-président{nameOf("vice_president")} confirme, le Fondateur{nameOf("founder")} valide. Avant la dernière signature, rien n&apos;entre dans les comptes et rien n&apos;est publié.</p>
      {missing.length > 0 && <p className="note note-warn">Personne n&apos;a encore cette fonction : {missing.map((f) => FUNCTIONS[f]).join(", ")}. Sans elle, aucune opération ne peut être validée.{can(user, "users.manage") && <> <Link href="/gestion/utilisateurs">Équipe et rôles</Link></>}</p>}
      <h2>À signer par vous ({todo.length})</h2>{todo.length ? todo.map(card) : <p className="panel meta">Rien à signer.</p>}
      <h2>En attente d&apos;une autre personne ({others.length})</h2>{others.length ? others.map(card) : <p className="panel meta">Aucune demande.</p>}
      <h2>Terminées</h2>{past.length ? past.map(card) : <p className="panel meta">Aucune demande terminée.</p>}
      <Pages path="/gestion/validations" params={p} page={page} total={count!.n} /></>
  );
}
