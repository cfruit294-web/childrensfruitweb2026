import { audit } from "@/lib/audit";
import { today } from "@/lib/accounting";
import { getUser } from "@/lib/auth";
import { q, tx } from "@/lib/db";
import { can } from "@/lib/permissions";

const TABLES = ["settings", "currencies", "counters", "donors", "accounts", "projects", "payment_methods", "journal_entries", "journal_lines", "closed_periods", "fiscal_years", "donations", "donation_proofs", "donation_notes", "receipts", "incomes", "expenses", "reconciliations", "missions", "commitments", "published_reports", "approvals", "comments", "contents", "subscribers", "audit_logs", "user_functions", "course_categories", "courses", "course_versions", "chapters", "lessons", "media_objects", "resources", "questions", "quizzes", "quiz_questions", "enrollments", "lesson_progress", "resource_progress", "quiz_attempts", "attempt_answers", "attempt_grants", "signatures", "certificates", "certificate_decisions", "certificate_signatures"];
/** Copie lisible des données, sans mots de passe, sessions, liens secrets ni contenu des fichiers. */
export async function GET() {
  const user = await getUser();
  if (!user || !can(user, "settings.manage")) return new Response("Introuvable", { status: 404 });
  const data = await tx(async (run) => {
    await run("set transaction isolation level repeatable read");
    const out: Record<string, unknown[]> = {};
    for (const t of TABLES) out[t] = await run(`select * from ${t}`);
    out.users = await run("select id, email, name, role, can_verify, active, approved_at, access, about, phone, country, city, created_at, first_names, last_name, official_name, name_confirmed_at, birth_date from users");
    // Sans l'empreinte du lien envoyé au parent.
    out.guardian_consents = await run("select id, user_id, guardian_name, relation, email, phone, statement, requested_at, granted_at, withdrawn_at from guardian_consents");
    out.files = await run("select id, kind, name, mime, size, sha256, created_at from files");
    return out;
  });
  await audit(q, user, "Copie des données téléchargée", "backup", today());
  return new Response(JSON.stringify({ date: new Date().toISOString(), data }, null, 1), { headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="childrensfruit-${today()}.json"`, "Cache-Control": "private, no-store" } });
}
