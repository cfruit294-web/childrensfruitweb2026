import { speak, type Say } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
import Image from "next/image";
import Link from "@/components/link";
import { SocialIcon, type SocialName } from "@/components/social-icon";
import { getArticles } from "@/lib/articles";
import { getHome } from "@/lib/home";
import { FACEBOOK_URL, formatDate, PHONE, TIKTOK_URL, WHATSAPP_CONTACT, YOUTUBE_URL } from "@/lib/site";

const SOCIAL: [SocialName, string, string][] = [
  ["facebook", "Facebook", FACEBOOK_URL],
  ["youtube", "YouTube", YOUTUBE_URL],
  ["tiktok", "TikTok", TIKTOK_URL],
  ["whatsapp", "WhatsApp", `https://wa.me/${WHATSAPP_CONTACT}`],
];
const links = (say: Say) => [
  ["/", say("Accueil", "Home")], ["/a-propos", say("À propos", "About")], ["/programmes", say("Nos programmes", "Our programmes")], ["/webtv", say("Films et productions", "Films and productions")],
  ["/live", "Live"], ["/blog", "Blog"], ["/evenements", say("Événements", "Events")], ["/don", say("Faire un don", "Donate")], ["/partenariat", "Contact"],
];

export async function Footer() {
  const lang = await getLang(), say = speak(lang);
  const articles = (await getArticles()).slice(0, 3);
  return (
    <footer className="footer">
      <div className="container footer-grid">
        <div>
          <Image src="/logo.webp" alt="Children's Fruit" width={140} height={40} className="footer-logo" />
          <p>{say("Organisation chrétienne qui éduque et accompagne les enfants, les jeunes et les familles par la Parole de Dieu, le mentorat et l'audiovisuel.", "A Christian organisation that educates and supports children, young people and families through the Word of God, mentoring and film.")}</p>
          <p><em>{say("« Porte ta croix et suis-moi »", "“Take up your cross and follow me”")}</em></p>
          <address>Riviera, Abidjan, Côte d&apos;Ivoire<br /><a href={`tel:${PHONE.replaceAll(" ", "")}`}>{PHONE}</a></address>
        </div>
        <nav aria-label={say("Liens rapides", "Quick links")}>
          <h2>{say("Liens rapides", "Quick links")}</h2>
          <ul>{links(say).map(([href, label]) => <li key={href}><Link href={href}>{label}</Link></li>)}</ul>
        </nav>
        <div>
          <h2>{say("Articles récents", "Recent articles")}</h2>
          <ul className="footer-posts">
            {articles.map((a) => (
              <li key={a.slug}>
                <span><Image src={a.image} alt="" fill sizes="72px" /></span>
                <div><Link href={a.href}>{(lang === "en" && a.en ? a.en : a.fr).title}</Link><time dateTime={a.date}>{formatDate(a.date, lang)}</time></div>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2>{say("En images", "In pictures")}</h2>
          <ul className="footer-gallery">
            {getHome(lang).gallery.slice(0, 6).map((g) => <li key={g.image}><Link href={g.href}><Image src={g.image} alt={g.alt} fill sizes="110px" /></Link></li>)}
          </ul>
        </div>
      </div>
      <div className="container footer-end">
        <ul className="social">
          {SOCIAL.map(([icon, name, href]) => <li key={name}><a href={href} target="_blank" rel="noopener noreferrer" aria-label={name}><SocialIcon name={icon} /></a></li>)}
        </ul>
        <p>© {new Date().getFullYear()} Children&apos;s Fruit. {say("Tous droits réservés.", "All rights reserved.")}</p>
        <p className="footer-legal"><Link href="/confidentialite">{say("Confidentialité", "Privacy")}</Link><Link href="/conditions">{say("Conditions d'utilisation", "Terms of use")}</Link></p>
        <a href="#haut" className="to-top">{say("Haut de page", "Back to top")}</a>
      </div>
    </footer>
  );
}
