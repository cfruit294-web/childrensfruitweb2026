import type { Metadata } from "next";
import Link from "@/components/link";
import { speak } from "@/lib/lang";
import { getLang, getSay } from "@/lib/lang-server";
import { pageMeta } from "@/lib/seo";
import { Breadcrumb } from "@/components/blog/breadcrumb";
import { Explore } from "@/components/explore";

export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return pageMeta({
  title: say("Conditions d'utilisation", "Terms of use"),
  description: say("Les règles du site de Children's Fruit : usage des textes, photos et vidéos, annonce des dons, décharges et liens vers les autres services.", "The rules of the Children's Fruit website: use of texts, photos and videos, donation pledges, receipts and links to other services."),
  path: "/conditions",
});
}

export default async function Page() {
  const lang = await getLang(), say = speak(lang);
  return (
    <>
      <header className="h-page navy"><div className="container"><h1>{say("Conditions d'utilisation", "Terms of use")}</h1><Breadcrumb items={[{ name: say("Accueil", "Home"), href: "/" }, { name: say("Conditions d'utilisation", "Terms of use"), href: "/conditions" }]} /></div></header>
      {lang === "en" ? <English /> : <French />}
      <Explore pages={["aPropos", "don", "partenariat"]} />
    </>
  );
}

const French = () => (
  <div className="container section narrow">
    <h2>Le site</h2>
    <p>Ce site présente Children&apos;s Fruit, organisation chrétienne à but non lucratif basée à Riviera, Abidjan, Côte d&apos;Ivoire. Son accès est libre et gratuit.</p>
    <h2>Les contenus</h2>
    <p>Les textes, photos et vidéos sont proposés pour un usage personnel. Vous pouvez partager les liens librement. Pour réutiliser un contenu, <Link href="/partenariat">demandez-nous d&apos;abord l&apos;autorisation</Link>.</p>
    <h2>Les dons</h2>
    <p>Aucun paiement n&apos;est effectué sur ce site. Sur la page <Link href="/don">Faire un don</Link>, vous annoncez votre don, puis vous l&apos;envoyez avec un moyen de paiement indiqué par notre équipe. Vérifiez toujours le nom du bénéficiaire avant d&apos;envoyer.</p>
    <p>Une annonce n&apos;est pas un don reçu. La décharge est établie seulement après vérification de la réception de l&apos;argent. Elle confirme le don ; ce n&apos;est pas une attestation fiscale. Chacun peut <Link href="/decharge">vérifier une décharge</Link> avec son numéro.</p>
    <h2>Les formations</h2>
    <p>Les <Link href="/formations">formations</Link> sont gratuites et demandent un compte. Elles sont ouvertes à partir de 10 ans. Avant 18 ans, l&apos;accord d&apos;un parent ou tuteur est obligatoire. Le compte est personnel : répondez vous-même aux questionnaires et aux examens.</p>
    <p>Certaines formations donnent un certificat, après l&apos;examen final et l&apos;accord de nos responsables. Il atteste que la formation de Children&apos;s Fruit a été suivie et réussie ; ce n&apos;est pas un diplôme d&apos;État. Il peut être révoqué en cas d&apos;erreur ou de fraude. Chacun peut <Link href="/certificat">vérifier un certificat</Link>.</p>
    <h2>Les liens extérieurs</h2>
    <p>Le site renvoie vers YouTube, WhatsApp, Facebook et TikTok. Ces services ont leurs propres règles, dont nous ne sommes pas responsables.</p>
    <h2>Vos informations</h2>
    <p>Consultez notre <Link href="/confidentialite">politique de confidentialité</Link>.</p>
  </div>
);
const English = () => (
  <div className="container section narrow">
    <h2>The website</h2>
    <p>This website presents Children&apos;s Fruit, a non-profit Christian organisation based in Riviera, Abidjan, Côte d&apos;Ivoire. Access is free and open to all.</p>
    <h2>The content</h2>
    <p>The texts, photos and videos are offered for personal use. You may share the links freely. To reuse any content, <Link href="/partenariat">please ask us for permission first</Link>.</p>
    <h2>Donations</h2>
    <p>No payment is made on this site. On the <Link href="/don">Donate</Link> page, you pledge your donation, then you send it using a payment method given by our team. Always check the name of the recipient before sending.</p>
    <p>A pledge is not a donation received. The receipt is issued only after we have checked that the money has arrived. It confirms the donation; it is not a tax certificate. Anyone can <Link href="/decharge">verify a receipt</Link> with its number.</p>
    <h2>Classroom</h2>
    <p>The <Link href="/formations">courses</Link> are free and require an account. They are open from the age of 10. Under 18, the consent of a parent or guardian is required. The account is personal: answer the quizzes and exams yourself.</p>
    <p>Some courses give a certificate, after the final exam and the approval of our leaders. It states that the Children&apos;s Fruit course was taken and passed; it is not a state diploma. It may be revoked in case of error or fraud. Anyone can <Link href="/certificat">verify a certificate</Link>.</p>
    <h2>External links</h2>
    <p>The site links to YouTube, WhatsApp, Facebook and TikTok. These services have their own rules, for which we are not responsible.</p>
    <h2>Your information</h2>
    <p>Please read our <Link href="/confidentialite">privacy policy</Link>.</p>
  </div>
);
