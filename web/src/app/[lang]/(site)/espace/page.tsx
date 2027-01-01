import { reply } from "@/lib/learn-text";
import { speak } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
import Link from "@/components/link";
import { ActionForm } from "@/components/dons/action-form";
import { Field } from "@/components/dons/fields";
import { MissionCard } from "@/components/espace/mission-card";
import { LearnerSteps } from "@/components/formations/learner-steps";
import { NameNotice } from "@/components/formations/official-name";
import { MyCourses } from "@/components/formations/my-courses";
import { VideoCard } from "@/components/video/video-card";
import { accessOf } from "@/lib/access";
import { today } from "@/lib/accounting";
import { requireUser } from "@/lib/auth";
import { getCatalog } from "@/lib/catalog";
import { q } from "@/lib/db";
import { REPORT_KINDS, type MemberReport } from "@/lib/member-reports";
import { MISSION_SQL, myCommitments, type Mission } from "@/lib/missions";
import { isStaff } from "@/lib/permissions";
import { mailReady } from "@/lib/notify";
import { PHONE, WHATSAPP_CONTACT } from "@/lib/site";
import { markRead, resendCode, verifyEmail } from "../connexion/actions";

export default async function Page() {
  const lang = await getLang(), say = speak(lang);
  const user = await requireUser(), access = await accessOf(user), now = today();
  const [mine, open, notes, reports, catalog] = await Promise.all([
    access.missions ? myCommitments(user.id) : [],
    access.missions ? q<Mission>(`${MISSION_SQL} where m.status = 'open' and m.due_on >= $2::date and not exists (select 1 from commitments c where c.mission_id = m.id and c.user_id = $1 and c.status <> 'withdrawn') order by m.due_on limit 20`, [user.id, now]) : [],
    q<{ id: number; title: string; body: string; link: string }>("select id, title, body, link from notifications where user_id = $1 and read_at is null and (for_donor or not $2::boolean) order by id desc limit 5", [user.id, isStaff(user)]),
    q<MemberReport>("select id, kind, title from published_reports where status = 'published' and ((kind = 'activity' and $1::boolean) or (kind = 'finance' and $2::boolean)) order by published_at desc limit 3", [access.activity, access.finance]),
    access.videos ? getCatalog().catch(() => null) : null,
  ]);
  const doing = mine.filter((c) => c.status === "committed"), free = open.filter((m) => m.taken < m.places).slice(0, 3), late = doing.filter((c) => c.promised_on < now).length;
  return (
    <>
      <h1>{say("Bonjour", "Hello")} {user.name}</h1>
      {user.role === "student" && <><NameNotice user={user.id} /><LearnerSteps user={user} back="/espace" /><MyCourses user={user.id} /></>}
      {!isStaff(user) && user.role !== "student" && !(user.verified && user.approved) && <section className="panel"><h2>{say("Ouverture de votre espace", "Opening your account")}</h2>
        <ol className="e-steps">
          <li className={user.verified ? "done" : "now"}><strong>{say("Confirmer votre e-mail", "Confirm your e-mail")}</strong> {user.verified ? say("Fait.", "Done.") : mailReady() ? say(`Un code à 6 chiffres a été envoyé à ${user.email}.`, `A 6-digit code was sent to ${user.email}.`) : say("L'envoi d'e-mails n'est pas encore activé : notre équipe confirmera votre adresse.", "E-mail sending is not active yet: our team will confirm your address.")}</li>
          <li className={user.approved ? "done" : user.verified ? "now" : ""}><strong>{say("Validation par l'équipe Children's Fruit", "Approval by the Children's Fruit team")}</strong> {user.approved ? say("Fait.", "Done.") : say("Notre équipe vérifie chaque compte. Vous recevrez un message.", "Our team checks every account. You will receive a message.")}</li>
          <li><strong>{say("Votre espace s'ouvre", "Your account opens")}</strong> {user.role === "partner" ? say("Missions, vidéos et rapports.", "Missions, videos and reports.") : say("Missions, vidéos.", "Missions, videos.")}</li>
        </ol>
        {!user.verified && mailReady() && <><ActionForm action={verifyEmail} submit={say("Confirmer mon e-mail", "Confirm my e-mail")} button="btn btn-gold"><Field label={say("Code reçu par e-mail", "Code received by e-mail")} name="code" required maxLength={10} inputMode="numeric" autoComplete="one-time-code" hint={say("Regardez aussi dans les indésirables.", "Check your spam folder too.")} /></ActionForm><ActionForm action={resendCode} submit={say("Envoyer un nouveau code", "Send a new code")} className="" button="btn btn-outline btn-sm" /></>}
        <p>{say("Une question ? Appelez le", "Any questions? Call")} {PHONE} {say("ou", "or")} <a href={`https://wa.me/${WHATSAPP_CONTACT}`} target="_blank" rel="noopener noreferrer">{say("écrivez-nous par WhatsApp", "write to us on WhatsApp")}</a>. {say("En attendant, la", "In the meantime, the")} <Link href="/webtv">Web TV</Link> {say("est ouverte à tous.", "is open to everyone.")}</p></section>}
      {notes.length > 0 && (
        <section className="panel notes"><h2>Messages</h2><ul>{notes.map((n) => <li key={n.id}><strong>{n.title}</strong> {n.body} {n.link && <Link href={n.link}>{say("Voir", "View")}</Link>}</li>)}</ul>
          <ActionForm action={markRead} submit={say("Marquer comme lus", "Mark as read")} className="" button="btn btn-outline btn-sm" /></section>
      )}
      {access.missions && <>
        <dl className="tiles">
          <div><dt>{say("Missions en cours", "Missions in progress")}</dt><dd>{doing.length}</dd></div><div><dt>{say("En retard", "Late")}</dt><dd>{late}</dd></div>
          <div><dt>{say("En attente de validation", "Awaiting approval")}</dt><dd>{mine.filter((c) => c.status === "submitted").length}</dd></div><div><dt>{say("Missions accomplies", "Missions completed")}</dt><dd>{mine.filter((c) => c.status === "validated").length}</dd></div>
        </dl>
        <div className="head"><h2>{say("Ce que j'ai promis", "What I promised")}</h2></div>
        {doing.length ? <ul className="e-missions">{doing.map((c) => <MissionCard key={c.id} id={c.mission_id} title={c.title} due={c.due_on} today={now} mine={c} />)}</ul> : <p className="panel">{say("Vous n'avez pas de mission en cours.", "You have no mission in progress.")}</p>}
        <div className="head"><h2>{say("Missions à prendre", "Missions available")}</h2><Link href="/espace/missions" className="btn btn-outline btn-sm">{say("Toutes les missions", "All missions")}</Link></div>
        {free.length ? <ul className="e-missions">{free.map((m) => <MissionCard key={m.id} id={m.id} title={m.title} category={m.category} place={m.place} due={m.due_on} today={now} free={m.places - m.taken} />)}</ul> : <p className="panel">{say("Aucune mission à prendre pour le moment.", "No mission available at the moment.")}</p>}
      </>}
      {reports.length > 0 && <><h2>{say("Derniers rapports", "Latest reports")}</h2><ul className="e-missions">{reports.map((r) => <li key={r.id} className="panel e-mission"><p className="meta">{reply(lang, REPORT_KINDS[r.kind])}</p><h3><Link href={`/espace/rapports/${r.id}`}>{r.title}</Link></h3></li>)}</ul></>}
      {catalog && catalog.videos.length > 0 && <><div className="head"><h2>{say("Dernières vidéos", "Latest videos")}</h2><Link href="/espace/videos" className="btn btn-outline btn-sm">{say("Toutes les vidéos", "All videos")}</Link></div><div className="vgrid">{catalog.videos.slice(0, 4).map((v) => <VideoCard key={v.id} video={v} />)}</div></>}
    </>
  );
}
