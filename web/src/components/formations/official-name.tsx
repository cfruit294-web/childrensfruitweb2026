import { reply } from "@/lib/learn-text";
import { getSay } from "@/lib/lang-server";
import Link from "@/components/link";
import { Check, Field } from "@/components/dons/fields";
import { NAME_NOTICE } from "@/lib/certificate-types";
import { getName, type OfficialName } from "@/lib/certificates";

/** Rappel tant que l'étudiant n'a pas confirmé son nom. */
export async function NameNotice({ user }: { user: number }) {
  const say = await getSay();
  if ((await getName(user)).confirmed) return null;
  return <section className="panel"><h2>{say("Vérifiez votre nom", "Check your name")}</h2><p>{say(NAME_NOTICE, reply("en", NAME_NOTICE))}</p><Link className="btn btn-gold btn-sm" href="/espace/certificats">{say("Vérifier mon nom", "Check my name")}</Link></section>;
}
export async function NameFields({ name }: { name: OfficialName }) {
  const say = await getSay();
  return <><div className="two"><Field label={say("Prénoms", "First names")} name="first_names" required maxLength={80} defaultValue={name.first_names} autoComplete="given-name" /><Field label={say("Nom de famille", "Last name")} name="last_name" required maxLength={60} defaultValue={name.last_name} autoComplete="family-name" /></div>
  <Field label={say("Nom à écrire sur le certificat", "Name to print on the certificate")} name="official_name" required maxLength={100} defaultValue={name.official_name} hint={say("Exactement comme il doit apparaître, par exemple : Awa Marie Koné.", "Exactly as it should appear, for example: Awa Marie Koné.")} /></>;
}
export async function NameCheck() {
  const say = await getSay();
  return <Check name="sure" required label={say("J'ai vérifié l'orthographe. Ce nom sera écrit sur mes certificats et visible par toute personne qui scanne leur code de vérification.", "I have checked the spelling. This name will be printed on my certificates and visible to anyone who scans their verification code.")} />;
}
