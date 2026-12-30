import Image from "next/image";
import Link from "next/link";
import { SectionTitle } from "@/components/home/section-title";
import { Icon } from "@/components/video/icon";
import { formatWhen, getEvents, type Event } from "@/lib/home";
import { WHATSAPP_CONTACT, YOUTUBE_URL } from "@/lib/site";

/** Un événement à venir sans lien propose de s'inscrire par WhatsApp. */
export function EventList({ events, past }: { events: Event[]; past?: boolean }) {
  return (
    <ul className="h-events">
      {events.map((e) => {
        const href = e.link || (past ? "" : `https://wa.me/${WHATSAPP_CONTACT}?text=${encodeURIComponent(`Bonjour Children's Fruit,\n\nJe souhaite participer à : ${e.title} (${formatWhen(e)}).`)}`);
        const label = e.linkLabel || (e.link ? "En savoir plus" : "Participer");
        return (
          <li key={e.title + e.start}>
            <div className="h-event-img"><Image src={e.image || "/accueil/hero.webp"} alt="" fill sizes="(max-width: 700px) 100vw, 220px" /></div>
            <div>
              <p className="h-cat">{e.category}</p>
              <h3>{e.title}</h3>
              <p className="h-event-meta"><span><Icon name="calendar" /><time dateTime={e.start}>{formatWhen(e)}</time></span><span><Icon name="pin" />{e.place}</span></p>
              <p>{e.text}</p>
            </div>
            {href && (href.startsWith("/")
              ? <Link href={href} className="btn btn-outline" aria-label={`${label} : ${e.title}`}>{label}</Link>
              : <a href={href} target="_blank" rel="noopener noreferrer" className="btn btn-green" aria-label={`${label} : ${e.title}`}>{label}</a>)}
          </li>
        );
      })}
    </ul>
  );
}

export function NoEvent() {
  return (
    <div className="h-noevent">
      <Icon name="calendar" />
      <p>Aucune date n&apos;est annoncée pour le moment. Restez en lien avec Children&apos;s Fruit pour connaître nos prochaines activités.</p>
      <a href={`${YOUTUBE_URL}?sub_confirmation=1`} target="_blank" rel="noopener noreferrer" className="btn btn-green">S&apos;abonner sur YouTube</a>
    </div>
  );
}

export async function EventsSection() {
  const { upcoming } = await getEvents();
  return (
    <section className="section tint">
      <div className="container">
        <SectionTitle label="Restez en lien" title="Prochains événements et activités" />
        {upcoming.length ? <EventList events={upcoming.slice(0, 3)} /> : <NoEvent />}
        <p className="actions center"><Link href="/evenements" className="btn btn-outline">Tous les événements</Link></p>
      </div>
    </section>
  );
}
