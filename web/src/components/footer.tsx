import Image from "next/image";
import Link from "next/link";
import { PHONE, WHATSAPP_CONTACT, YOUTUBE_URL } from "@/lib/site";

const SOCIAL = [
  ["YouTube", YOUTUBE_URL],
  ["Facebook", "https://www.facebook.com/profile.php?id=100083583445615"],
  ["TikTok", "https://www.tiktok.com/@cfruit225"],
  ["WhatsApp", `https://wa.me/${WHATSAPP_CONTACT}`],
];

export function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-grid">
        <div>
          <Image src="/logo.webp" alt="Children's Fruit" width={140} height={40} />
          <p><em>« Porte ta croix et suis moi »</em></p>
          <p>Contenu multimédia inspirant et actions caritatives pour transformer des vies.</p>
        </div>
        <div>
          <h2>Navigation</h2>
          <ul>
            <li><Link href="/webtv">Web TV</Link></li>
            <li><Link href="/live">Live</Link></li>
            <li><Link href="/blog">Blog</Link></li>
            <li><Link href="/don">Faire un don</Link></li>
            <li><Link href="/partenariat">Contact</Link></li>
          </ul>
        </div>
        <div>
          <h2>Suivez-nous</h2>
          <ul>
            {SOCIAL.map(([name, href]) => (
              <li key={name}><a href={href} target="_blank" rel="noopener noreferrer">{name}</a></li>
            ))}
            <li><a href={`tel:${PHONE.replaceAll(" ", "")}`}>{PHONE}</a></li>
          </ul>
        </div>
      </div>
      <p className="container footer-end">© Children&apos;s Fruit. Tous droits réservés.</p>
    </footer>
  );
}
