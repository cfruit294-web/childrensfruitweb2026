import type { Metadata } from "next";
import Link from "next/link";
import { PHONE, WHATSAPP_CONTACT } from "@/lib/site";
import { pageMeta } from "@/lib/seo";
import { Breadcrumb } from "@/components/blog/breadcrumb";
import { Explore } from "@/components/explore";

export const metadata: Metadata = pageMeta({
  title: "Politique de confidentialité",
  description: "Quelles informations le site de Children's Fruit enregistre, à quoi elles servent, qui peut les voir et comment les faire supprimer.",
  path: "/confidentialite",
});

export default function Page() {
  return (
    <>
      <header className="h-page navy"><div className="container"><h1>Politique de confidentialité</h1><Breadcrumb items={[{ name: "Accueil", href: "/" }, { name: "Confidentialité", href: "/confidentialite" }]} /></div></header>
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
        <h2>Votre inscription à la newsletter</h2>
        <p>Quand vous vous inscrivez, nous enregistrons votre adresse e-mail et la date. L&apos;adresse sert uniquement à vous envoyer nos nouvelles. Seul l&apos;administrateur du site la voit. Le message de bienvenue contient un lien pour vous désinscrire, et vous pouvez nous demander de supprimer l&apos;adresse.</p>
        <h2>Ce que vous nous envoyez par WhatsApp</h2>
        <p>Les formulaires de contact préparent un message dans WhatsApp. Ces messages ne sont pas enregistrés sur ce site : votre message nous parvient seulement si vous l&apos;envoyez. Nous l&apos;utilisons pour vous répondre et, si vous l&apos;avez demandé, pour vous écrire.</p>
        <h2>Les services extérieurs</h2>
        <ul>
          <li>Les vidéos sont lues par YouTube, en mode de confidentialité renforcé. YouTube reçoit votre adresse IP quand son lecteur s&apos;affiche.</li>
          <li>La carte de la page <Link href="/partenariat">Contact</Link> vient d&apos;OpenStreetMap, qui reçoit aussi votre adresse IP.</li>
          <li>L&apos;hébergeur du site traite les données techniques de connexion nécessaires à son fonctionnement et à sa sécurité.</li>
        </ul>
        <h2>Vos demandes</h2>
        <p>Pour consulter, corriger ou supprimer des informations que vous nous avez envoyées, ou pour demander le retrait d&apos;une photo, écrivez-nous par <a href={`https://wa.me/${WHATSAPP_CONTACT}`} target="_blank" rel="noopener noreferrer">WhatsApp</a> ou appelez le {PHONE}.</p>
      </div>
      <Explore pages={["aPropos", "partenariat", "webtv"]} />
    </>
  );
}
