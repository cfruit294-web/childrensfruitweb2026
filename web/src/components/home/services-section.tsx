import Link from "next/link";
import { SectionTitle } from "@/components/home/section-title";
import { Icon, type IconName } from "@/components/video/icon";

const SERVICES: [IconName, string, string, string][] = [
  ["film", "Production de films chrétiens", "Écrire, tourner et diffuser des histoires qui font réfléchir.", "/webtv/categorie/films"],
  ["book", "Enseignement biblique", "Des enseignements et des temps de prière à suivre chez soi.", "/webtv/categorie/enseignements"],
  ["child", "Programmes pour enfants", "Des contenus et des activités à la portée des plus jeunes.", "/webtv/categorie/enfants"],
  ["youth", "Développement de la jeunesse", "Parler vrai aux jeunes de leurs choix et de leur conduite.", "/webtv/categorie/jeunesse"],
  ["heart", "Sensibilisation des familles", "Aborder le mariage, la dot et la vie de famille.", "/webtv/categorie/famille"],
  ["live", "Médias et communication", "Une Web TV chrétienne ouverte à tous, partout.", "/webtv"],
];

export function ServicesSection() {
  return (
    <section className="section">
      <div className="container">
        <SectionTitle label="Nos initiatives" title="Ouvrir des portes par la foi et l'éducation" />
        <ul className="h-services">
          {SERVICES.map(([icon, title, text, href]) => (
            <li key={title}>
              <span className="h-icon"><Icon name={icon} /></span>
              <h3><Link href={href}>{title}</Link></h3>
              <p>{text}</p>
              <span className="h-more" aria-hidden="true">En savoir plus</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
