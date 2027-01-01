import { speak } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
import Image from "next/image";
import Link from "@/components/link";
import { SectionTitle } from "@/components/home/section-title";
import { getTeam } from "@/lib/home";

const initials = (name: string) => name.replace(/^(Papa|Maman|Frère|Sœur|Pasteur)\s+/i, "").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

/** Sans membre dans equipe.json, la section disparaît. */
export async function TeamSection() {
  const lang = await getLang(), say = speak(lang);
  const team = getTeam(lang);
  if (!team.length) return null;
  return (
    <section className="section" id="equipe">
      <div className="container">
        <SectionTitle label={say("Celles et ceux qui portent la mission", "The people behind the mission")} title={say("Des personnes engagées, une même vision", "Committed people, one shared vision")} />
        <ul className="h-team">
          {team.map((m) => (
            <li key={m.name}>
              <div className="h-photo">{m.photo ? <Image src={m.photo} alt={m.name} fill sizes="160px" /> : <span aria-hidden="true">{initials(m.name)}</span>}</div>
              <h3>{m.name}</h3>
              {m.role && <p>{m.role}</p>}
              {m.bio && <p>{m.bio}</p>}
              {m.links.length > 0 && <p className="h-team-links">{m.links.map((l) => l.href.startsWith("/") ? <Link key={l.href} href={l.href} aria-label={say(`${l.label} de ${m.name}`, `${l.label} of ${m.name}`)}>{l.label}</Link> : <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" aria-label={say(`${l.label} de ${m.name}`, `${l.label} of ${m.name}`)}>{l.label}</a>)}</p>}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
