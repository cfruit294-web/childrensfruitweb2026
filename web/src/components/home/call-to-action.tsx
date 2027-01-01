import type { Say } from "@/lib/lang";
import { getSay } from "@/lib/lang-server";
import Image from "next/image";
import Link from "@/components/link";
import { Icon, type IconName } from "@/components/video/icon";

const ways = (say: Say): [IconName, string, string, string, string][] => [
  ["youth", say("Devenir bénévole", "Become a volunteer"), say("Offrez votre temps, vos talents et votre expérience à nos activités.", "Give your time, talents and experience to our activities."), say("Je deviens bénévole", "I want to volunteer"), "/connexion/creer-un-compte?type=benevole"],
  ["hands", say("Devenir partenaire", "Become a partner"), say("Construisez avec nous des initiatives éducatives et chrétiennes utiles.", "Build useful educational and Christian initiatives with us."), say("Je deviens partenaire", "I want to partner"), "/connexion/creer-un-compte?type=partenaire"],
  ["gift", say("Soutenir la mission", "Support the mission"), say("Aidez-nous à faire vivre nos programmes, nos productions et nos actions.", "Help us keep our programmes, productions and work going."), say("Je soutiens", "I want to give"), "/don"],
];

export async function CallToAction() {
  const say = await getSay();
  return (
    <section className="h-help navy">
      <Image src="/blog/concert-2020/concert_01.webp" alt="" fill sizes="100vw" />
      <div className="container">
        <h2>{say("Comment participer à la mission ?", "How can you take part in the mission?")}</h2>
        <p>{say("Chaque don, chaque prière, chaque partenariat et chaque geste nous aide à continuer d'éduquer, d'inspirer et de guider les nouvelles générations.", "Every gift, every prayer, every partnership and every act helps us keep educating, inspiring and guiding the new generations.")}</p>
        <ul>
          {ways(say).map(([icon, title, text, label, href]) => (
            <li key={href}><Icon name={icon} /><h3>{title}</h3><p>{text}</p><Link href={href} className="btn btn-light">{label}</Link></li>
          ))}
        </ul>
      </div>
    </section>
  );
}
