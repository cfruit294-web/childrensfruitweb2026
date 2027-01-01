import { getLang } from "@/lib/lang-server";
import Image from "next/image";
import Link from "@/components/link";
import { Icon } from "@/components/video/icon";
import { formatMinutes } from "@/lib/course-types";
import { coverOf } from "@/lib/courses";
import type { CourseCard as Course } from "@/lib/learning";
import { counted, levelText, speak } from "@/lib/learn-text";

export const percentOf = (c: Pick<Course, "done" | "required">) => (c.required ? Math.floor((c.done / c.required) * 100) : 0);
export const Bar = ({ value, label }: { value: number; label: string }) => (
  <div className="f-bar"><div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}><i style={{ width: `${value}%` }} /></div><span>{value} %</span></div>
);
export function Cover({ course: c, priority }: { course: Pick<Course, "cover" | "video">; priority?: boolean }) {
  const src = coverOf(c.cover, c.video);
  // Une photo du site peut être réservée aux inscrits : le navigateur la demande lui-même, avec sa session.
  return <div className={`f-cover${src?.startsWith("/media/") ? " f-whole" : ""}`}>{src ? <Image src={src} alt="" fill priority={priority} unoptimized={src.startsWith("/media/")} sizes="(max-width: 700px) 100vw, 430px" /> : <Icon name="book" />}</div>;
}
export async function CourseCard({ course: c, priority }: { course: Course; priority?: boolean }) {
  const lang = await getLang(), p = percentOf(c), say = speak(lang);
  return (
    <article className="f-card"><Cover course={c} priority={priority} />
      <div className="f-body">
        <p className="f-tags">{c.category && <span>{c.category}</span>}<span>{levelText(lang, c.level)}</span>{lang === "fr" && c.language === "en" && <span>En anglais</span>}{c.certified && <span className="f-cert">{say("Certificat", "Certificate")}</span>}</p>
        <h3 lang={c.language}><Link href={`/formations/${c.slug}`}>{c.title}</Link></h3>
        <p className="f-text" lang={c.language}>{c.summary}</p>
        <p className="meta">{formatMinutes(c.minutes)}, {counted(lang)(c.chapters, "chapitre", "chapter")}</p>
        {c.enrolled && <Bar value={c.enrolled === "completed" ? 100 : p} label={say(`Progression : ${c.title}`, `Progress: ${c.title}`)} />}
        <span className="f-more" aria-hidden="true">{c.enrolled === "completed" ? say("Revoir", "Review") : c.enrolled ? say("Continuer", "Continue") : say("Découvrir", "Discover")}</span>
      </div>
    </article>
  );
}
