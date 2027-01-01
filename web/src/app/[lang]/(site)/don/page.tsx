import { type Lang, type Say, speak } from "@/lib/lang";
import { getLang, getSay } from "@/lib/lang-server";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "@/components/link";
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
export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return pageMeta({
    title: say("Faire un don pour les enfants et les jeunes", "Give for children and young people"),
    description: say("Soutenez Children's Fruit à Abidjan : annoncez votre don, suivez sa vérification et recevez votre décharge officielle.", "Support Children's Fruit in Abidjan: pledge your donation, follow its verification and receive your official receipt."),
    path: "/don",
  });
}

const steps = (say: Say) => [
  [say("Vous annoncez votre don", "You pledge your donation"), say("Remplissez le formulaire. Aucun paiement n'est effectué sur ce site.", "Fill in the form. No payment is made on this site.")],
  [say("Vous envoyez l'argent", "You send the money"), say("Vous recevez les moyens de paiement approuvés par notre équipe.", "You receive the payment methods approved by our team.")],
  [say("Vous joignez la preuve", "You attach the proof"), say("Une capture d'écran ou un reçu PDF, depuis votre page de suivi.", "A screenshot or a PDF receipt, from your tracking page.")],
  [say("Vous recevez votre décharge", "You receive your receipt"), say("Elle est émise dès que nous avons constaté la réception de l'argent.", "It is issued as soon as we have confirmed that the money has arrived.")],
];

/** Seulement les indicateurs choisis par l'équipe, calculés sur les dons vérifiés. */
async function getIndicators(): Promise<[string, string][]> {
  const lang = await getLang(), say = speak(lang);
  const show = await getSetting("indicators");
  const out: [string, string][] = [];
  const totals = (sql: string) => q<{ currency: string; amount: number }>(sql);
  if (show.total) for (const t of await totals("select received_currency currency, sum(received_amount)::bigint amount from donations where status = 'verified' group by 1 order by received_currency = 'XOF' desc, 1")) out.push([formatMoney(t.amount, t.currency, lang), say("de dons reçus et vérifiés", "in donations received and verified")]);
  const n = (await one<{ donors: number; projects: number }>("select (select count(distinct donor_id)::int from donations where status = 'verified') donors, (select count(*)::int from projects where status = 'active' and public and not is_general) projects"))!;
  if (show.donors && n.donors) out.push([formatNumber(n.donors, lang), n.donors > 1 ? say("donateurs vérifiés", "verified donors") : say("donateur vérifié", "verified donor")]);
  if (show.projects && n.projects) out.push([formatNumber(n.projects, lang), n.projects > 1 ? say("projets actifs", "active projects") : say("projet actif", "active project")]);
  if (show.allocated) for (const t of await totals("select e.currency, sum(l.debit - l.credit)::bigint amount from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.id = l.account_id join projects p on p.id = l.project_id where a.type = 'expense' and not p.is_general group by 1 having sum(l.debit - l.credit) > 0 order by e.currency = 'XOF' desc, 1")) out.push([formatMoney(t.amount, t.currency, lang), say("utilisés pour nos programmes", "spent on our programmes")]);
  return out;
}

async function load(lang: Lang) {
  if (!hasDb()) return null;
  try {
    const [projects, currencies, donation, indicators, user] = await Promise.all([listProjects("status = 'active' and public"), getCurrencies(), getSetting("donation"), getIndicators(), getUser()]);
    return { projects: projects.map((p) => (lang === "en" ? { ...p, name: p.name_en || p.name, description: p.description_en || p.description } : p)), currencies, suggested: donation.suggested, indicators, user };
  } catch (e) {
    console.error("Page de don :", e);
    return null;
  }
}

export default async function Page() {
  const lang = await getLang(), say = speak(lang);
  const data = await load(lang);
  return (
    <div className="don">
      <section className="d-hero">
        <div className="container">
          <div>
            <Breadcrumb items={[{ name: say("Accueil", "Home"), href: "/" }, { name: say("Faire un don", "Donate"), href: "/don" }]} />
            <h1>{say("Votre générosité peut changer des vies", "Your generosity can change lives")}</h1>
            <p>{say("Chaque contribution aide Children's Fruit à éduquer, inspirer et guider les enfants et les jeunes, par l'éducation chrétienne, le mentorat et l'audiovisuel.", "Every contribution helps Children's Fruit to educate, inspire and guide children and young people through Christian education, mentoring and media.")}</p>
            <p className="actions"><a href="#formulaire" className="btn btn-gold">{say("Faire un don", "Donate")}</a><Link href="/a-propos" className="btn btn-line">{say("Découvrir notre mission", "Discover our mission")}</Link></p>
            <p className="d-portal">{say("Déjà partenaire ?", "Already a partner?")} <Link href="/espace">{say("Accéder à mon espace", "Go to my account")}</Link></p>
          </div>
          <div className="d-hero-img"><Image src="/accueil/choeur.webp" alt={say("Le chœur de Children's Fruit sur scène", "The Children's Fruit choir on stage")} fill priority sizes="(max-width: 900px) 100vw, 560px" /></div>
        </div>
      </section>

      {data && data.projects.length > 0 && (
        <section className="section container">
          <div className="d-title"><h2>{say("Ce que votre don peut soutenir", "What your donation can support")}</h2><p>{say("Choisissez un projet : votre don lui sera réservé.", "Choose a project: your donation will be set aside for it.")}</p></div>
          <ul className="d-cards">
            {data.projects.filter((p) => !p.is_general).map((p) => (
              <li key={p.id}><span className="d-icon"><Icon name={p.icon as IconName} /></span><h3>{p.name}</h3><p>{p.description}</p><SupportButton projectId={p.id} name={p.name} /></li>
            ))}
          </ul>
        </section>
      )}

      <section className="d-trust navy">
        <div className="container">
          <h2>{say("Un don suivi du début à la fin", "A donation followed from start to finish")}</h2>
          <ol>{steps(say).map(([title, text]) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}</ol>
          {data && data.indicators.length > 0 && <dl>{data.indicators.map(([value, label]) => <div key={label + value}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
        </div>
      </section>

      <section className="section container d-give" id="formulaire">
        <div className="d-title"><h2>{say("J'annonce mon don", "Pledge my donation")}</h2><p>{say("Votre intention est enregistrée avec une référence unique. Elle n'est comptée comme un don qu'après vérification.", "Your pledge is recorded with a unique reference. It is counted as a donation only after verification.")}</p></div>
        {data ? (
          <DonationForm action={donate} currencies={data.currencies} projects={data.projects.map(({ id, name }) => ({ id, name }))} suggested={data.suggested} user={data.user} />
        ) : (
          <div className="panel center">
            <p>{say("Merci de vouloir soutenir Children's Fruit. Le formulaire n'est pas disponible pour le moment. Écrivez-nous : notre équipe vous donnera les moyens de paiement disponibles.", "Thank you for wanting to support Children's Fruit. The form is not available at the moment. Write to us: our team will give you the available payment methods.")}</p>
            <a className="btn btn-gold" href={`https://wa.me/${WHATSAPP_DONATION}?text=${encodeURIComponent(say("Bonjour, je souhaite faire un don à Children's Fruit.", "Hello, I would like to make a donation to Children's Fruit."))}`} target="_blank" rel="noopener noreferrer">{say("Écrire par WhatsApp", "Write on WhatsApp")}</a>
          </div>
        )}
        <p className="meta center">{say("Vos informations servent uniquement au suivi de votre don.", "Your information is only used to follow up your donation.")} <Link href="/confidentialite">{say("Confidentialité", "Privacy")}</Link> · <Link href="/decharge">{say("Vérifier une décharge", "Verify a receipt")}</Link></p>
      </section>
      <Explore pages={["programmes", "aPropos", "partenariat", "decharge"]} />
    </div>
  );
}
