import { Icon, type IconName } from "@/components/video/icon";

const PILLARS: [IconName, string, string][] = [
  ["book", "Éducation chrétienne", "Enseigner les valeurs bibliques et encourager la croissance spirituelle."],
  ["youth", "Mentorat des jeunes", "Guider les jeunes vers une vie responsable et pleine de sens."],
  ["heart", "Vie de famille", "Fortifier les familles par les principes chrétiens et l'éducation."],
  ["film", "Ministère audiovisuel", "Éduquer, inspirer et transmettre un message par le film et les médias."],
];

export function MissionPillars({ hideTitle }: { hideTitle?: boolean }) {
  return (
    <section className="h-pillars">
      <h2 className={hideTitle ? "sr" : "container"}>Nos piliers</h2>
      <ul className="container">
        {PILLARS.map(([icon, title, text]) => (
          <li key={title}><span className="h-icon"><Icon name={icon} /></span><div><h3>{title}</h3><p>{text}</p></div></li>
        ))}
      </ul>
    </section>
  );
}
