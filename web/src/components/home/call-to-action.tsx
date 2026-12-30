import Image from "next/image";
import Link from "next/link";
import { Icon, type IconName } from "@/components/video/icon";

const WAYS: [IconName, string, string, string, string][] = [
  ["youth", "Devenir bénévole", "Offrez votre temps, vos talents et votre expérience à nos activités.", "Je deviens bénévole", "/connexion/creer-un-compte?type=benevole"],
  ["hands", "Devenir partenaire", "Construisez avec nous des initiatives éducatives et chrétiennes utiles.", "Je deviens partenaire", "/connexion/creer-un-compte?type=partenaire"],
  ["gift", "Soutenir la mission", "Aidez-nous à faire vivre nos programmes, nos productions et nos actions.", "Je soutiens", "/don"],
];

export function CallToAction() {
  return (
    <section className="h-help navy">
      <Image src="/blog/concert-2020/concert_01.webp" alt="" fill sizes="100vw" />
      <div className="container">
        <h2>Comment participer à la mission ?</h2>
        <p>Chaque don, chaque prière, chaque partenariat et chaque geste nous aide à continuer d&apos;éduquer, d&apos;inspirer et de guider les nouvelles générations.</p>
        <ul>
          {WAYS.map(([icon, title, text, label, href]) => (
            <li key={href}><Icon name={icon} /><h3>{title}</h3><p>{text}</p><Link href={href} className="btn btn-light">{label}</Link></li>
          ))}
        </ul>
      </div>
    </section>
  );
}
