import { reply } from "@/lib/learn-text";
import { speak, to } from "@/lib/lang";
import { getLang, getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import { clientIp, limit } from "@/lib/auth";
import { hasDb } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { checkReceipt } from "@/lib/receipt-check";
import { formatDate } from "@/lib/site";
import { pageMeta } from "@/lib/seo";
import { Breadcrumb } from "@/components/blog/breadcrumb";

export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return pageMeta({
    title: say("Vérifier une décharge de don", "Verify a donation receipt"),
    description: say("Saisissez le numéro d'une décharge pour vérifier qu'elle a bien été émise par Children's Fruit : son état et sa date s'affichent aussitôt.", "Enter a receipt number to check that it was issued by Children's Fruit: its status and date appear straight away."),
    path: "/decharge",
  });
}

export default async function Page({ searchParams }: PageProps<"/[lang]/decharge">) {
  const lang = await getLang(), say = speak(lang);
  const { numero } = await searchParams;
  const number = typeof numero === "string" ? numero.replace(/\0/g, "").trim().toUpperCase().slice(0, 60) : "";
  let error = "", r;
  if (number && hasDb()) {
    try { await limit("decharge", await clientIp(), 30, 10); r = await checkReceipt("number", number); } catch (e) { if (!(e instanceof UserError)) throw e; error = reply(lang, e.message); }
  }
  return (
    <div className="don section"><div className="container narrow-2">
      <Breadcrumb items={[{ name: say("Accueil", "Home"), href: "/" }, { name: say("Faire un don", "Donate"), href: "/don" }, { name: say("Vérifier une décharge", "Verify a receipt"), href: "/decharge" }]} />
      <h1>{say("Vérifier une décharge", "Verify a receipt")}</h1>
      <p>{say("Saisissez le numéro inscrit sur le document.", "Enter the number printed on the document.")}</p>
      <form className="panel form" action={to(lang, "/decharge")}>
        <label>{say("Numéro de la décharge", "Receipt number")}<input name="numero" required maxLength={60} defaultValue={number} placeholder="CF-DON-…" /></label>
        <button className="btn btn-gold">{say("Vérifier", "Verify")}</button>
      </form>
      {error && <p className="note note-bad" role="alert">{error}</p>}
      {number && !error && (r
        ? <p className={r.revoked ? "note note-bad" : "note note-ok"} role="status">{r.revoked ? say(`La décharge ${r.number} a été annulée par ${r.org}. Elle n'est plus valable.`, `Receipt ${r.number} has been cancelled by ${r.org}. It is no longer valid.`) : say(`Décharge authentique. ${r.number} a été émise par ${r.org} le ${formatDate(new Date(r.issued_at).toISOString())}.`, `Genuine receipt. ${r.number} was issued by ${r.org} on ${formatDate(new Date(r.issued_at).toISOString(), "en")}.`)}</p>
        : <p className="note note-bad" role="status">{say("Aucune décharge ne porte ce numéro.", "No receipt has this number.")}</p>)}
    </div></div>
  );
}
