import { getSay } from "@/lib/lang-server";
import Image from "next/image";

/** Mise en page commune : connexion, création de compte, mot de passe oublié. */
export async function LoginShell({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  const say = await getSay();
  return <div className="don e-login">
    <div className="e-photo"><Image src="/accueil/choeur.webp" alt="" fill priority sizes="(max-width: 900px) 100vw, 45vw" /><p>{say("« Servez-vous les uns les autres par amour. »", "“Serve one another in love.”")}<br /><span>{say("Galates 5:13", "Galatians 5:13")}</span></p></div>
    <div className="e-form"><div><h1>{title}</h1><p>{intro}</p>{children}</div></div>
  </div>;
}
