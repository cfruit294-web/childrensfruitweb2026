import { reply } from "@/lib/learn-text";
import { speak, to } from "@/lib/lang";
import { getLang, getSay, go } from "@/lib/lang-server";
import type { Metadata } from "next";
import { Breadcrumb } from "@/components/blog/breadcrumb";
import { clientIp, limit } from "@/lib/auth";
import { checkCertificate, findByCode, readCode, type PublicCertificate } from "@/lib/certificates";
import { hasDb } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { pageMeta } from "@/lib/seo";
import { formatDate } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return pageMeta({
    title: say("Vérifier un certificat", "Verify a certificate"),
    description: say("Saisissez le numéro de vérification d'un certificat de formation pour voir le certificat délivré par Children's Fruit et savoir s'il est toujours valable.", "Enter the verification number of a course certificate to see the certificate issued by Children's Fruit and check that it is still valid."),
    path: "/certificat",
  });
}
export default async function Page({ searchParams }: { searchParams: Promise<{ numero?: string | string[] }> }) {
  const lang = await getLang(), say = speak(lang);
  const { numero } = await searchParams, number = typeof numero === "string" ? numero.replace(/\0/g, "").trim().toUpperCase().slice(0, 40) : "";
  const code = readCode(number);
  let error = "", c: PublicCertificate | undefined, found: string | undefined;
  if (number && hasDb()) {
    try { await limit("certificat", await clientIp(), 30, 10); if (code) found = await findByCode(code); else c = await checkCertificate("number", number); } catch (e) { if (!(e instanceof UserError)) throw e; error = e.message; }
  }
  if (found) await go(`/certificat/${found}`);
  return (
    <div className="don section"><div className="container narrow-2">
      <Breadcrumb items={[{ name: say("Accueil", "Home"), href: "/" }, { name: say("Formations", "Classroom"), href: "/formations" }, { name: say("Vérifier un certificat", "Verify a certificate"), href: "/certificat" }]} />
      <h1>{say("Vérifier un certificat", "Verify a certificate")}</h1><p>{say("Saisissez le numéro de vérification inscrit en bas du certificat, ou scannez son code. Le certificat s'affiche.", "Enter the verification number printed at the bottom of the certificate, or scan its code. The certificate will be displayed.")}</p>
      <form className="panel form" action={to(lang, "/certificat")}><label>{say("Numéro de vérification", "Verification number")}<input autoComplete="off" autoCapitalize="characters" spellCheck={false} name="numero" required maxLength={40} defaultValue={number} placeholder="A1B2-C3D4-E5F6-7890" /></label><button className="btn btn-gold">{say("Vérifier", "Verify")}</button></form>
      {error && <p className="note note-bad" role="alert">{reply(lang, error)}</p>}
      {/* Le numéro du registre se devine : il ne montre ni le nom ni le PDF. */}
      {number && !error && (!c ? <p className="note note-bad" role="status">{say("Aucun certificat ne porte ce numéro.", "No certificate has this number.")}</p>
        : c.status === "issued" ? <div className="note note-ok" role="status"><p><strong>{say("Certificat valable.", "Valid certificate.")}</strong> {c.number} {say("a été délivré par Children's Fruit le", "was issued by Children's Fruit on")} {formatDate(new Date(c.issued_at!).toISOString(), lang)}{say(", pour la formation « ", ", for the course “")}<span lang={c.language}>{c.course}</span>{say(" ».", "”.")}</p><p>{say("Ceci est le numéro du registre. Pour voir le certificat et le nom, saisissez le numéro de vérification.", "This is the register number. To see the certificate and the name, enter the verification number.")}</p></div>
        : <p className="note note-bad" role="status">{say(`Le certificat ${c.number} a été révoqué. Il n'est plus valable.`, `Certificate ${c.number} has been revoked. It is no longer valid.`)}</p>)}
    </div></div>
  );
}
