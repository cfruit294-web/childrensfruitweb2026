import "server-only";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/auth";
import { UserError } from "@/lib/errors";
import { can, needsTwofa, type Permission, type User } from "@/lib/permissions";

export type State = { ok?: string; error?: string; link?: string; /** Adresse à ouvrir après la réussite. */ go?: string; at?: number };

/** Transforme une opération en réponse claire. Les détails techniques restent dans les journaux du serveur. */
export async function attempt(fn: () => Promise<Omit<State, "error"> | string>): Promise<State> {
  try {
    const r = await fn();
    return { ...(typeof r === "string" ? { ok: r } : r), at: Date.now() };
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e) throw e; // redirections de Next.js
    if (e instanceof UserError) return { error: e.message, at: Date.now() };
    const { code, constraint, message = "" } = e as { code?: string; constraint?: string; message?: string };
    if (/PERIODE_CLOSE/.test(message)) return { error: "Ce mois est clôturé. Choisissez une date dans un mois ouvert.", at: Date.now() };
    if (code === "23505") {
      return { error: constraint === "donations_tx_once" ? "Cette référence de transaction a déjà servi à confirmer un autre don." : /key/.test(constraint ?? "") && /source|request/.test(constraint ?? "") ? "Cette opération est déjà enregistrée." : "Cet élément existe déjà.", at: Date.now() };
    }
    if (/^(Compte déjà utilisé|Devise différente|Enregistrement définitif|Décharge définitive|Publication refusée|Version publiée|Inscription refusée|Accord refusé|Chapitre verrouillé|Examen verrouillé|Correction refusée|Correction incomplète|Tentative refusée|Copie déjà rendue|Temps écoulé|Accès à la formation suspendu|Certificat refusé|Certificat définitif|Décision refusée|Signature refusée|Délivrance refusée)/.test(message)) return { error: `${message}.`, at: Date.now() };
    const id = randomUUID().slice(0, 8);
    // Sans les valeurs envoyées : elles peuvent contenir des données personnelles.
    console.error(`[${id}]`, code ?? "", constraint ?? "", message, (e as Error)?.stack?.split("\n").slice(1, 6).join("\n"));
    return { error: `Une erreur est survenue. Rien n'a été enregistré. Code : ${id}`, at: Date.now() };
  }
}

/** Toute opération de gestion revérifie la session et le droit, quel que soit l'écran d'origine. */
export const staff = (permission: Permission | Permission[], fn: (user: User) => Promise<Omit<State, "error"> | string>) =>
  attempt(async () => {
    const user = await getUser();
    if (!user) throw new UserError("Votre session a expiré. Reconnectez-vous.");
    if (needsTwofa(user)) throw new UserError("Activez d'abord la double authentification, puis recommencez.");
    if (![permission].flat().some((p) => can(user, p))) throw new UserError("Vous n'avez pas le droit de faire cette opération.");
    const result = await fn(user);
    revalidatePath("/gestion", "layout");
    return result;
  });
