import Image from "next/image";
import Link from "next/link";
import { SocialIcon, type SocialName } from "@/components/social-icon";
import { getArticles } from "@/lib/articles";
import { HOME } from "@/lib/home";
import { FACEBOOK_URL, formatDate, PHONE, TIKTOK_URL, WHATSAPP_CONTACT, YOUTUBE_URL } from "@/lib/site";

const SOCIAL: [SocialName, string, string][] = [
  ["facebook", "Facebook", FACEBOOK_URL],
  ["youtube", "YouTube", YOUTUBE_URL],
  ["tiktok", "TikTok", TIKTOK_URL],
  ["whatsapp", "WhatsApp", `https://wa.me/${WHATSAPP_CONTACT}`],
];
const LINKS = [
  ["/", "Accueil"], ["/a-propos", "À propos"], ["/programmes", "Nos programmes"], ["/webtv", "Films et productions"],
  ["/live", "Live"], ["/blog", "Blog"], ["/evenements", "Événements"], ["/don", "Faire un don"], ["/partenariat", "Contact"],
];

export function Footer() {
  const articles = getArticles().slice(0, 3);
  return (
    <footer className="footer">
      <div className="container footer-grid">
        <div>
          <Image src="/logo.webp" alt="Children's Fruit" width={140} height={40} className="footer-logo" />
          <p>Organisation chrétienne qui éduque et accompagne les enfants, les jeunes et les familles par la Parole de Dieu, le mentorat et l&apos;audiovisuel.</p>
          <p><em>« Porte ta croix et suis-moi »</em></p>
          <address>Riviera, Abidjan, Côte d&apos;Ivoire<br /><a href={`tel:${PHONE.replaceAll(" ", "")}`}>{PHONE}</a></address>
        </div>
        <nav aria-label="Liens rapides">
          <h2>Liens rapides</h2>
          <ul>{LINKS.map(([href, label]) => <li key={href}><Link href={href}>{label}</Link></li>)}</ul>
        </nav>
        <div>
          <h2>Articles récents</h2>
          <ul className="footer-posts">
            {articles.map((a) => (
              <li key={a.slug}>
                <span><Image src={a.image} alt="" fill sizes="72px" /></span>
                <div><Link href={a.href}>{a.fr.title}</Link><time dateTime={a.date}>{formatDate(a.date)}</time></div>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2>En images</h2>
          <ul className="footer-gallery">
            {HOME.gallery.slice(0, 6).map((g) => <li key={g.image}><Link href={g.href}><Image src={g.image} alt={g.alt} fill sizes="110px" /></Link></li>)}
          </ul>
        </div>
      </div>
      <div className="container footer-end">
        <ul className="social">
          {SOCIAL.map(([icon, name, href]) => <li key={name}><a href={href} target="_blank" rel="noopener noreferrer" aria-label={name}><SocialIcon name={icon} /></a></li>)}
        </ul>
        <p>© {new Date().getFullYear()} Children&apos;s Fruit. Tous droits réservés.</p>
        <p className="footer-legal"><Link href="/confidentialite">Confidentialité</Link><Link href="/conditions">Conditions d&apos;utilisation</Link></p>
        <a href="#haut" className="to-top">Haut de page</a>
      </div>
    </footer>
  );
}
