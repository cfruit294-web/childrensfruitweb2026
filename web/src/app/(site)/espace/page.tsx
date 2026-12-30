import Link from "next/link";
import { ActionForm } from "@/components/dons/action-form";
import { Field } from "@/components/dons/fields";
import { MissionCard } from "@/components/espace/mission-card";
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
      <h1>Bonjour {user.name}</h1>
      {!isStaff(user) && !(user.verified && user.approved) && <section className="panel"><h2>Ouverture de votre espace</h2>
        <ol className="e-steps">
          <li className={user.verified ? "done" : "now"}><strong>Confirmer votre e-mail</strong> {user.verified ? "Fait." : mailReady() ? `Un code à 6 chiffres a été envoyé à ${user.email}.` : "L'envoi d'e-mails n'est pas encore activé : notre équipe confirmera votre adresse."}</li>
          <li className={user.approved ? "done" : user.verified ? "now" : ""}><strong>Validation par l&apos;équipe Children&apos;s Fruit</strong> {user.approved ? "Fait." : "Notre équipe vérifie chaque compte. Vous recevrez un message."}</li>
          <li><strong>Votre espace s&apos;ouvre</strong> Missions, vidéos{user.role === "partner" && " et rapports"}.</li>
        </ol>
        {!user.verified && mailReady() && <><ActionForm action={verifyEmail} submit="Confirmer mon e-mail" button="btn btn-gold"><Field label="Code reçu par e-mail" name="code" required maxLength={10} inputMode="numeric" autoComplete="one-time-code" hint="Regardez aussi dans les indésirables." /></ActionForm><ActionForm action={resendCode} submit="Envoyer un nouveau code" className="" button="btn btn-outline btn-sm" /></>}
        <p>Une question ? Appelez le {PHONE} ou <a href={`https://wa.me/${WHATSAPP_CONTACT}`} target="_blank" rel="noopener noreferrer">écrivez-nous par WhatsApp</a>. En attendant, la <Link href="/webtv">Web TV</Link> est ouverte à tous.</p></section>}
      {notes.length > 0 && (
        <section className="panel notes"><h2>Messages</h2><ul>{notes.map((n) => <li key={n.id}><strong>{n.title}</strong> {n.body} {n.link && <Link href={n.link}>Voir</Link>}</li>)}</ul>
          <ActionForm action={markRead} submit="Marquer comme lus" className="" button="btn btn-outline btn-sm" /></section>
      )}
      {access.missions && <>
        <dl className="tiles">
          <div><dt>Missions en cours</dt><dd>{doing.length}</dd></div><div><dt>En retard</dt><dd>{late}</dd></div>
          <div><dt>En attente de validation</dt><dd>{mine.filter((c) => c.status === "submitted").length}</dd></div><div><dt>Missions accomplies</dt><dd>{mine.filter((c) => c.status === "validated").length}</dd></div>
        </dl>
        <div className="head"><h2>Ce que j&apos;ai promis</h2></div>
        {doing.length ? <ul className="e-missions">{doing.map((c) => <MissionCard key={c.id} id={c.mission_id} title={c.title} due={c.due_on} today={now} mine={c} />)}</ul> : <p className="panel">Vous n&apos;avez pas de mission en cours.</p>}
        <div className="head"><h2>Missions à prendre</h2><Link href="/espace/missions" className="btn btn-outline btn-sm">Toutes les missions</Link></div>
        {free.length ? <ul className="e-missions">{free.map((m) => <MissionCard key={m.id} id={m.id} title={m.title} category={m.category} place={m.place} due={m.due_on} today={now} free={m.places - m.taken} />)}</ul> : <p className="panel">Aucune mission à prendre pour le moment.</p>}
      </>}
      {reports.length > 0 && <><h2>Derniers rapports</h2><ul className="e-missions">{reports.map((r) => <li key={r.id} className="panel e-mission"><p className="meta">{REPORT_KINDS[r.kind]}</p><h3><Link href={`/espace/rapports/${r.id}`}>{r.title}</Link></h3></li>)}</ul></>}
      {catalog && catalog.videos.length > 0 && <><div className="head"><h2>Dernières vidéos</h2><Link href="/espace/videos" className="btn btn-outline btn-sm">Toutes les vidéos</Link></div><div className="vgrid">{catalog.videos.slice(0, 4).map((v) => <VideoCard key={v.id} video={v} />)}</div></>}
    </>
  );
}
