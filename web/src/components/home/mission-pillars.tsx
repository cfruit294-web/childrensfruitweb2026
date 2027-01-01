import type { Say } from "@/lib/lang";
import { getSay } from "@/lib/lang-server";
import { Icon, type IconName } from "@/components/video/icon";

const pillars = (say: Say): [IconName, string, string][] => [
  ["book", say("Éducation chrétienne", "Christian education"), say("Enseigner les valeurs bibliques et encourager la croissance spirituelle.", "Teaching biblical values and encouraging spiritual growth.")],
  ["youth", say("Mentorat des jeunes", "Youth mentoring"), say("Guider les jeunes vers une vie responsable et pleine de sens.", "Guiding young people towards a responsible and meaningful life.")],
  ["heart", say("Vie de famille", "Family life"), say("Fortifier les familles par les principes chrétiens et l'éducation.", "Strengthening families through Christian principles and education.")],
  ["film", say("Ministère audiovisuel", "Film and media ministry"), say("Éduquer, inspirer et transmettre un message par le film et les médias.", "Educating, inspiring and sharing a message through film and media.")],
];

export async function MissionPillars({ hideTitle }: { hideTitle?: boolean }) {
  const say = await getSay();
  return (
    <section className="h-pillars">
      <h2 className={hideTitle ? "sr" : "container"}>{say("Nos piliers", "Our pillars")}</h2>
      <ul className="container">
        {pillars(say).map(([icon, title, text]) => (
          <li key={title}><span className="h-icon"><Icon name={icon} /></span><div><h3>{title}</h3><p>{text}</p></div></li>
        ))}
      </ul>
    </section>
  );
}
