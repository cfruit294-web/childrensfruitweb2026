import type { Metadata } from "next";
import { clientIp, limit } from "@/lib/auth";
import { hasDb } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { checkReceipt } from "@/lib/receipt-check";
import { formatDate } from "@/lib/site";
import { pageMeta } from "@/lib/seo";
import { Breadcrumb } from "@/components/blog/breadcrumb";

export const metadata: Metadata = pageMeta({
  title: "Vérifier une décharge de don",
  description: "Saisissez le numéro d'une décharge pour vérifier qu'elle a bien été émise par Children's Fruit : son état et sa date s'affichent aussitôt.",
  path: "/decharge",
});

export default async function Page({ searchParams }: PageProps<"/decharge">) {
  const { numero } = await searchParams;
  const number = typeof numero === "string" ? numero.replace(/\0/g, "").trim().toUpperCase().slice(0, 60) : "";
  let error = "", r;
  if (number && hasDb()) {
    try { await limit("decharge", await clientIp(), 30, 10); r = await checkReceipt("number", number); } catch (e) { if (!(e instanceof UserError)) throw e; error = e.message; }
  }
  return (
    <div className="don section"><div className="container narrow-2">
      <Breadcrumb items={[{ name: "Accueil", href: "/" }, { name: "Faire un don", href: "/don" }, { name: "Vérifier une décharge", href: "/decharge" }]} />
      <h1>Vérifier une décharge</h1>
      <p>Saisissez le numéro inscrit sur le document.</p>
      <form className="panel form" action="/decharge">
        <label>Numéro de la décharge<input name="numero" required maxLength={60} defaultValue={number} placeholder="CF-DON-…" /></label>
        <button className="btn btn-gold">Vérifier</button>
      </form>
      {error && <p className="note note-bad" role="alert">{error}</p>}
      {number && !error && (r
        ? <p className={r.revoked ? "note note-bad" : "note note-ok"} role="status">{r.revoked ? `La décharge ${r.number} a été annulée par ${r.org}. Elle n'est plus valable.` : `Décharge authentique. ${r.number} a été émise par ${r.org} le ${formatDate(new Date(r.issued_at).toISOString())}.`}</p>
        : <p className="note note-bad" role="status">Aucune décharge ne porte ce numéro.</p>)}
    </div></div>
  );
}
