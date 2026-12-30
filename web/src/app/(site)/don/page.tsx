import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { DonationForm, SupportButton } from "@/components/dons/donation-form";
import { Icon, type IconName } from "@/components/video/icon";
import { listProjects } from "@/lib/accounting";
import { getUser } from "@/lib/auth";
import { hasDb, one, q } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { getCurrencies, getSetting } from "@/lib/settings";
import { formatNumber, WHATSAPP_DONATION } from "@/lib/site";
import { donate } from "./actions";
import { pageMeta } from "@/lib/seo";
import { Breadcrumb } from "@/components/blog/breadcrumb";
import { Explore } from "@/components/explore";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMeta({
  title: "Faire un don pour les enfants et les jeunes",
  description: "Soutenez Children's Fruit à Abidjan : annoncez votre don, suivez sa vérification et recevez votre décharge officielle.",
  path: "/don",
});

const STEPS = [
  ["Vous annoncez votre don", "Remplissez le formulaire. Aucun paiement n'est effectué sur ce site."],
  ["Vous envoyez l'argent", "Vous recevez les moyens de paiement approuvés par notre équipe."],
  ["Vous joignez la preuve", "Une capture d'écran ou un reçu PDF, depuis votre page de suivi."],
  ["Vous recevez votre décharge", "Elle est émise dès que nous avons constaté la réception de l'argent."],
];

/** Seulement les indicateurs choisis par l'équipe, calculés sur les dons vérifiés. */
async function getIndicators(): Promise<[string, string][]> {
  const show = await getSetting("indicators");
  const out: [string, string][] = [];
  const totals = (sql: string) => q<{ currency: string; amount: number }>(sql);
  if (show.total) for (const t of await totals("select received_currency currency, sum(received_amount)::bigint amount from donations where status = 'verified' group by 1 order by received_currency = 'XOF' desc, 1")) out.push([formatMoney(t.amount, t.currency), "de dons reçus et vérifiés"]);
  const n = (await one<{ donors: number; projects: number }>("select (select count(distinct donor_id)::int from donations where status = 'verified') donors, (select count(*)::int from projects where status = 'active' and public and not is_general) projects"))!;
  if (show.donors && n.donors) out.push([formatNumber(n.donors), n.donors > 1 ? "donateurs vérifiés" : "donateur vérifié"]);
  if (show.projects && n.projects) out.push([formatNumber(n.projects), n.projects > 1 ? "projets actifs" : "projet actif"]);
  if (show.allocated) for (const t of await totals("select e.currency, sum(l.debit - l.credit)::bigint amount from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.id = l.account_id join projects p on p.id = l.project_id where a.type = 'expense' and not p.is_general group by 1 having sum(l.debit - l.credit) > 0 order by e.currency = 'XOF' desc, 1")) out.push([formatMoney(t.amount, t.currency), "utilisés pour nos programmes"]);
  return out;
}

async function load() {
  if (!hasDb()) return null;
  try {
    const [projects, currencies, donation, indicators, user] = await Promise.all([listProjects("status = 'active' and public"), getCurrencies(), getSetting("donation"), getIndicators(), getUser()]);
    return { projects, currencies, suggested: donation.suggested, indicators, user };
  } catch (e) {
    console.error("Page de don :", e);
    return null;
  }
}

export default async function Page() {
  const data = await load();
  return (
    <div className="don">
      <section className="d-hero">
        <div className="container">
          <div>
            <Breadcrumb items={[{ name: "Accueil", href: "/" }, { name: "Faire un don", href: "/don" }]} />
            <h1>Votre générosité peut changer des vies</h1>
            <p>Chaque contribution aide Children&apos;s Fruit à éduquer, inspirer et guider les enfants et les jeunes, par l&apos;éducation chrétienne, le mentorat et l&apos;audiovisuel.</p>
            <p className="actions"><a href="#formulaire" className="btn btn-gold">Faire un don</a><Link href="/a-propos" className="btn btn-line">Découvrir notre mission</Link></p>
            <p className="d-portal">Déjà partenaire ? <Link href="/espace">Accéder à mon espace</Link></p>
          </div>
          <div className="d-hero-img"><Image src="/accueil/choeur.webp" alt="Le chœur de Children's Fruit sur scène" fill priority sizes="(max-width: 900px) 100vw, 560px" /></div>
        </div>
      </section>

      {data && data.projects.length > 0 && (
        <section className="section container">
          <div className="d-title"><h2>Ce que votre don peut soutenir</h2><p>Choisissez un projet : votre don lui sera réservé.</p></div>
          <ul className="d-cards">
            {data.projects.filter((p) => !p.is_general).map((p) => (
              <li key={p.id}><span className="d-icon"><Icon name={p.icon as IconName} /></span><h3>{p.name}</h3><p>{p.description}</p><SupportButton projectId={p.id} name={p.name} /></li>
            ))}
          </ul>
        </section>
      )}

      <section className="d-trust navy">
        <div className="container">
          <h2>Un don suivi du début à la fin</h2>
          <ol>{STEPS.map(([title, text]) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}</ol>
          {data && data.indicators.length > 0 && <dl>{data.indicators.map(([value, label]) => <div key={label + value}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
        </div>
      </section>

      <section className="section container d-give" id="formulaire">
        <div className="d-title"><h2>J&apos;annonce mon don</h2><p>Votre intention est enregistrée avec une référence unique. Elle n&apos;est comptée comme un don qu&apos;après vérification.</p></div>
        {data ? (
          <DonationForm action={donate} currencies={data.currencies} projects={data.projects.map(({ id, name }) => ({ id, name }))} suggested={data.suggested} user={data.user} />
        ) : (
          <div className="panel center">
            <p>Merci de vouloir soutenir Children&apos;s Fruit. Le formulaire n&apos;est pas disponible pour le moment. Écrivez-nous : notre équipe vous donnera les moyens de paiement disponibles.</p>
            <a className="btn btn-gold" href={`https://wa.me/${WHATSAPP_DONATION}?text=${encodeURIComponent("Bonjour, je souhaite faire un don à Children's Fruit.")}`} target="_blank" rel="noopener noreferrer">Écrire par WhatsApp</a>
          </div>
        )}
        <p className="meta center">Vos informations servent uniquement au suivi de votre don. <Link href="/confidentialite">Confidentialité</Link> · <Link href="/decharge">Vérifier une décharge</Link></p>
      </section>
      <Explore pages={["programmes", "aPropos", "partenariat", "decharge"]} />
    </div>
  );
}
