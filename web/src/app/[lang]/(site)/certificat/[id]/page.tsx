import { type Lang, speak } from "@/lib/lang";
import { getLang, getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import Link from "@/components/link";
import { CertificateView } from "@/components/formations/certificate-view";
import { Facts } from "@/components/gestion/ui";
import { checkCertificate } from "@/lib/certificates";
import { hasDb } from "@/lib/db";
import { formatDate } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return { title: say("Vérification d'un certificat", "Certificate verification"), robots: { index: false } };
}
const date = (d: Date, lang: Lang) => formatDate(new Date(d).toISOString(), lang);
/** Page du code imprimé sur le certificat : l'identifiant ne se devine pas, le nom peut donc être comparé au document. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const lang = await getLang(), say = speak(lang);
  const { id } = await params, c = hasDb() && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) ? await checkCertificate("public_id", id) : undefined;
  const [title, tone, message] = !c ? [say("Certificat introuvable", "Certificate not found"), "note-bad", say("Aucun certificat Children's Fruit ne correspond à ce code.", "No Children's Fruit certificate matches this code.")]
    : c.status === "issued" ? [say("Certificat valable", "Valid certificate"), "note-ok", say("Ce certificat est authentique. Il a été délivré par Children's Fruit.", "This certificate is genuine. It was issued by Children's Fruit.")]
    : c.status === "revoked" ? [say("Certificat révoqué", "Certificate revoked"), "note-bad", say("Ce certificat n'est plus valable.", "This certificate is no longer valid.")] : [say("Certificat pas encore délivré", "Certificate not issued yet"), "note-warn", say("Ce certificat n'a pas encore été délivré par Children's Fruit.", "This certificate has not been issued by Children's Fruit yet.")];
  return (
    <div className="don section"><div className="container narrow-2">
      <h1>{title}</h1><p className={`note ${tone}`}>{message}</p>
      {c?.number && <div className="panel"><Facts rows={[[say("Numéro de vérification", "Verification number"), c.code], [say("Numéro du registre", "Register number"), c.number], [say("Nom", "Name"), c.name], [say("Formation", "Course"), <span key="f" lang={c.language}>{c.course}</span>], [say("Réussie le", "Passed on"), formatDate(c.achieved_on, lang)], [say("Délivré le", "Issued on"), date(c.issued_at!, lang)], [say("Révoqué le", "Revoked on"), c.revoked_at && date(c.revoked_at, lang)]]} /></div>}
      {c?.status === "issued" && <CertificateView url={`/certificat/${id}/pdf`} label={say(`Certificat de ${c.name}, « ${c.course} »`, `Certificate of ${c.name}, “${c.course}”`)} />}
      <p>{c?.number && say("Comparez ces informations avec le document. ", "Compare this information with the document. ")}<Link href="/certificat">{say("Vérifier un numéro", "Verify a number")}</Link></p>
    </div></div>
  );
}
