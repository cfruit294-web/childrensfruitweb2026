import type { Say } from "@/lib/lang";
import { getSay } from "@/lib/lang-server";
import Link from "@/components/link";
import { SectionTitle } from "@/components/home/section-title";
import { Icon, type IconName } from "@/components/video/icon";

const services = (say: Say): [IconName, string, string, string][] => [
  ["film", say("Production de films chrétiens", "Christian film production"), say("Écrire, tourner et diffuser des histoires qui font réfléchir.", "Writing, filming and sharing stories that make people think."), "/webtv/categorie/films"],
  ["book", say("Enseignement biblique", "Bible teaching"), say("Des enseignements et des temps de prière à suivre chez soi.", "Teachings and times of prayer to follow at home."), "/webtv/categorie/enseignements"],
  ["child", say("Programmes pour enfants", "Programmes for children"), say("Des contenus et des activités à la portée des plus jeunes.", "Content and activities suited to the youngest."), "/webtv/categorie/enfants"],
  ["youth", say("Développement de la jeunesse", "Youth development"), say("Parler vrai aux jeunes de leurs choix et de leur conduite.", "Speaking honestly to young people about their choices and conduct."), "/webtv/categorie/jeunesse"],
  ["heart", say("Sensibilisation des familles", "Family awareness"), say("Aborder le mariage, la dot et la vie de famille.", "Talking about marriage, the dowry and family life."), "/webtv/categorie/famille"],
  ["live", say("Médias et communication", "Media and communication"), say("Une Web TV chrétienne ouverte à tous, partout.", "A Christian Web TV open to everyone, everywhere."), "/webtv"],
];

export async function ServicesSection() {
  const say = await getSay();
  return (
    <section className="section">
      <div className="container">
        <SectionTitle label={say("Nos initiatives", "Our initiatives")} title={say("Ouvrir des portes par la foi et l'éducation", "Opening doors through faith and education")} />
        <ul className="h-services">
          {services(say).map(([icon, title, text, href]) => (
            <li key={title}>
              <span className="h-icon"><Icon name={icon} /></span>
              <h3><Link href={href}>{title}</Link></h3>
              <p>{text}</p>
              <span className="h-more" aria-hidden="true">{say("En savoir plus", "Find out more")}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
