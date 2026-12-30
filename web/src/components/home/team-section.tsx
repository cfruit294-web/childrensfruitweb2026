import Image from "next/image";
import { SectionTitle } from "@/components/home/section-title";
import { TEAM } from "@/lib/home";

const initials = (name: string) => name.replace(/^(Papa|Maman|Frère|Sœur|Pasteur)\s+/i, "").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

/** Sans membre dans equipe.json, la section disparaît. */
export function TeamSection() {
  if (!TEAM.length) return null;
  return (
    <section className="section" id="equipe">
      <div className="container">
        <SectionTitle label="Celles et ceux qui portent la mission" title="Des personnes engagées, une même vision" />
        <ul className="h-team">
          {TEAM.map((m) => (
            <li key={m.name}>
              <div className="h-photo">{m.photo ? <Image src={m.photo} alt={m.name} fill sizes="160px" /> : <span aria-hidden="true">{initials(m.name)}</span>}</div>
              <h3>{m.name}</h3>
              {m.role && <p>{m.role}</p>}
              {m.bio && <p>{m.bio}</p>}
              {m.links.length > 0 && <p className="h-team-links">{m.links.map((l) => <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" aria-label={`${l.label} de ${m.name}`}>{l.label}</a>)}</p>}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
