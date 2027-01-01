import type { Metadata } from "next";
import Link from "@/components/link";
import { PHONE, WHATSAPP_CONTACT } from "@/lib/site";
import { speak } from "@/lib/lang";
import { getLang, getSay } from "@/lib/lang-server";
import { pageMeta } from "@/lib/seo";
import { Breadcrumb } from "@/components/blog/breadcrumb";
import { Explore } from "@/components/explore";

export async function generateMetadata(): Promise<Metadata> {
  const say = await getSay();
  return pageMeta({
  title: say("Politique de confidentialité", "Privacy policy"),
  description: say("Quelles informations le site de Children's Fruit enregistre, à quoi elles servent, qui peut les voir et comment les faire supprimer.", "What information the Children's Fruit website records, what it is used for, who can see it and how to have it deleted."),
  path: "/confidentialite",
});
}

export default async function Page() {
  const lang = await getLang(), say = speak(lang);
  return (
    <>
      <header className="h-page navy"><div className="container"><h1>{say("Politique de confidentialité", "Privacy policy")}</h1><Breadcrumb items={[{ name: say("Accueil", "Home"), href: "/" }, { name: say("Confidentialité", "Privacy"), href: "/confidentialite" }]} /></div></header>
      {lang === "en" ? <English /> : <French />}
      <Explore pages={["aPropos", "partenariat", "webtv"]} />
    </>
  );
}

const French = () => (
  <div className="container section narrow">
    <p>Vous pouvez visiter ce site sans compte. Il n&apos;affiche pas de publicité et n&apos;utilise pas d&apos;outil de mesure d&apos;audience.</p>
    <h2>Ce qui reste dans votre navigateur</h2>
    <p>Vos vidéos favorites, votre historique, votre progression de lecture et les séries suivies sont enregistrés dans votre navigateur uniquement. Ils ne nous sont pas envoyés. Vous les supprimez en effaçant les données du site dans votre navigateur.</p>
    <h2>Vos dons et votre espace partenaire</h2>
    <p>Quand vous annoncez un don, nous enregistrons les informations du formulaire, puis les preuves de paiement que vous envoyez. Elles servent à vérifier le don, à établir la décharge et à tenir nos comptes. Seules les personnes chargées des dons y ont accès, et vos preuves ne sont jamais publiques.</p>
    <p>La vérification publique d&apos;une décharge montre son numéro, sa date et son état. Le code imprimé sur la décharge montre aussi le montant. Votre nom et vos coordonnées n&apos;apparaissent jamais. Les dons vérifiés restent dans nos comptes, même si vous fermez votre compte.</p>
    <p>Si vous créez un compte de bénévole ou de partenaire, nous gardons les informations de votre inscription, vos engagements, vos dates et vos comptes rendus. L&apos;équipe chargée des membres et des missions les utilise pour valider votre compte et organiser le travail. Les autres membres ne les voient pas. Les rapports publiés ne citent aucun nom.</p>
    <p>Si vous commentez une vidéo, votre commentaire est public, avec votre prénom et l&apos;initiale de votre nom. Vous pouvez le supprimer à tout moment. Notre équipe peut masquer un commentaire.</p>
    <p>Pour faire supprimer votre compte, écrivez-nous ou appelez-nous.</p>
    <p>Si vous créez un compte, votre mot de passe est enregistré sous une forme illisible. Un seul cookie, nécessaire à la connexion, est déposé quand vous vous connectez.</p>
    <h2>Vos formations</h2>
    <p>Si vous suivez une formation, nous enregistrons votre date de naissance, vos inscriptions, votre progression et vos résultats. Votre date de naissance sert uniquement à vérifier l&apos;âge minimum, 10 ans, et à savoir si un accord parental est nécessaire.</p>
    <p>Avant 18 ans, un parent ou tuteur doit donner son accord. Nous enregistrons alors son nom, son adresse e-mail, son téléphone s&apos;il est indiqué, le texte accepté et la date. Le parent peut retirer son accord à tout moment avec le lien reçu.</p>
    <p>Quand vous passez un examen, vos réponses et votre note sont enregistrées. Vous les voyez, ainsi que notre équipe chargée des formations. Les autres étudiants ne les voient jamais.</p>
    <p>Pour établir un certificat, nous vous demandons votre nom officiel. Les personnes qui valident et signent les certificats voient votre dossier. Chaque certificat porte un numéro de vérification tiré au hasard et un code à scanner. Toute personne à qui vous les donnez peut voir sur le site le certificat en PDF, avec votre nom, la formation, les dates et les signatures. Le numéro du registre, qui se suit, montre seulement la formation, la date et l&apos;état du certificat, sans votre nom. Votre note, votre âge et votre adresse e-mail n&apos;y apparaissent jamais.</p>
    <p>Nous gardons sans limite de durée vos inscriptions, votre progression, vos résultats et vos certificats. Ils forment votre parcours et permettent de vérifier un certificat des années plus tard. Vous, ou votre parent si vous êtes mineur, pouvez à tout moment nous demander de consulter, corriger ou supprimer vos informations.</p>
    <h2>Votre inscription à la newsletter</h2>
    <p>Quand vous vous inscrivez, nous enregistrons votre adresse e-mail et la date. L&apos;adresse sert uniquement à vous envoyer nos nouvelles. Seul l&apos;administrateur du site la voit. Le message de bienvenue contient un lien pour vous désinscrire, et vous pouvez nous demander de supprimer l&apos;adresse.</p>
    <h2>Ce que vous nous envoyez par WhatsApp</h2>
    <p>Les formulaires de contact préparent un message dans WhatsApp. Ces messages ne sont pas enregistrés sur ce site : votre message nous parvient seulement si vous l&apos;envoyez. Nous l&apos;utilisons pour vous répondre et, si vous l&apos;avez demandé, pour vous écrire.</p>
    <h2>Les services extérieurs</h2>
    <ul>
      <li>Les vidéos sont lues par YouTube, en mode de confidentialité renforcé. YouTube reçoit votre adresse IP quand son lecteur s&apos;affiche.</li>
      <li>La carte de la page <Link href="/partenariat">Contact</Link> vient d&apos;OpenStreetMap, qui reçoit aussi votre adresse IP.</li>
      <li>Les vidéos et les documents des formations peuvent être gardés chez Cloudflare, qui reçoit votre adresse IP quand vous les ouvrez.</li>
      <li>L&apos;hébergeur du site traite les données techniques de connexion nécessaires à son fonctionnement et à sa sécurité.</li>
    </ul>
    <h2>Vos demandes</h2>
    <p>Pour consulter, corriger ou supprimer des informations que vous nous avez envoyées, ou pour demander le retrait d&apos;une photo, écrivez-nous par <a href={`https://wa.me/${WHATSAPP_CONTACT}`} target="_blank" rel="noopener noreferrer">WhatsApp</a> ou appelez le {PHONE}.</p>
  </div>
);
const English = () => (
  <div className="container section narrow">
    <p>You can visit this site without an account. It shows no advertising and uses no audience measurement tool.</p>
    <h2>What stays in your browser</h2>
    <p>Your favourite videos, your history, your playback progress and the series you follow are stored in your browser only. They are not sent to us. You delete them by clearing the site data in your browser.</p>
    <h2>Your donations and your partner account</h2>
    <p>When you pledge a donation, we record the information in the form, then the proofs of payment you send. They are used to check the donation, issue the receipt and keep our accounts. Only the people in charge of donations have access to them, and your proofs are never public.</p>
    <p>The public verification of a receipt shows its number, its date and its status. The code printed on the receipt also shows the amount. Your name and contact details never appear. Verified donations remain in our accounts, even if you close your account.</p>
    <p>If you create a volunteer or partner account, we keep your registration information, your commitments, your dates and your reports. The team in charge of members and missions uses them to approve your account and organise the work. Other members do not see them. Published reports mention no names.</p>
    <p>If you comment on a video, your comment is public, with your first name and the initial of your last name. You can delete it at any time. Our team may hide a comment.</p>
    <p>To have your account deleted, write to us or call us.</p>
    <p>If you create an account, your password is stored in an unreadable form. A single cookie, needed to stay signed in, is set when you sign in.</p>
    <h2>Your courses</h2>
    <p>If you take a course, we record your date of birth, your enrolments, your progress and your results. Your date of birth is only used to check the minimum age, 10, and to know whether a parent&apos;s consent is needed.</p>
    <p>Under 18, a parent or guardian must give consent. We then record their name, their e-mail address, their phone number if given, the text accepted and the date. The parent can withdraw consent at any time with the link received.</p>
    <p>When you take an exam, your answers and your mark are recorded. You can see them, and so can our team in charge of courses. Other students never see them.</p>
    <p>To issue a certificate, we ask for your official name. The people who approve and sign certificates see your file. Each certificate carries a randomly drawn verification number and a code to scan. Anyone you give them to can see the certificate as a PDF on the site, with your name, the course, the dates and the signatures. The register number, which is sequential, only shows the course, the date and the status of the certificate, without your name. Your mark, your age and your e-mail address never appear.</p>
    <p>We keep your enrolments, your progress, your results and your certificates with no time limit. They make up your record and allow a certificate to be verified years later. You, or your parent if you are a minor, can ask us at any time to view, correct or delete your information.</p>
    <h2>Your newsletter subscription</h2>
    <p>When you subscribe, we record your e-mail address and the date. The address is only used to send you our news. Only the site administrator sees it. The welcome message contains a link to unsubscribe, and you can ask us to delete the address.</p>
    <h2>What you send us on WhatsApp</h2>
    <p>The contact forms prepare a message in WhatsApp. These messages are not recorded on this site: your message reaches us only if you send it. We use it to answer you and, if you asked for it, to write to you.</p>
    <h2>External services</h2>
    <ul>
      <li>Videos are played by YouTube, in privacy-enhanced mode. YouTube receives your IP address when its player is displayed.</li>
      <li>The map on the <Link href="/partenariat">Contact</Link> page comes from OpenStreetMap, which also receives your IP address.</li>
      <li>Course videos and documents may be stored with Cloudflare, which receives your IP address when you open them.</li>
      <li>The site host processes the technical connection data needed for its operation and security.</li>
    </ul>
    <h2>Your requests</h2>
    <p>To view, correct or delete information you have sent us, or to ask for a photo to be removed, write to us on <a href={`https://wa.me/${WHATSAPP_CONTACT}`} target="_blank" rel="noopener noreferrer">WhatsApp</a> or call {PHONE}.</p>
  </div>
);
