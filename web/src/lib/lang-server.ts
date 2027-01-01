import "server-only";
import { headers } from "next/headers";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { lang } from "next/root-params";
import { speak, to, type Lang } from "@/lib/lang";

/** Langue de la page affichée, lue dans son adresse. La gestion est en français. Pour les pages seulement : une opération utilise requestLang. */
export async function getLang(): Promise<Lang> {
  const l = await lang();
  if (l !== undefined && l !== "fr" && l !== "en") notFound();
  return l ?? "fr";
}
/** Page de la gestion : elle n'a pas de langue dans son adresse. */
export const inAdmin = async () => (await lang()) === undefined;
/** const say = await getSay(); say("Leçon", "Lesson") */
export const getSay = async () => speak(await getLang());
/** Redirige vers une page, dans la langue affichée. */
export async function go(path: string, permanent = false): Promise<never> { return (permanent ? permanentRedirect : redirect)(to(await getLang(), path)); }
/** Langue de la page d'où part une opération ou un téléchargement. */
export async function requestLang(): Promise<Lang> {
  try { return /^\/en(\/|$)/.test(new URL((await headers()).get("referer") ?? "").pathname) ? "en" : "fr"; } catch { return "fr"; }
}
