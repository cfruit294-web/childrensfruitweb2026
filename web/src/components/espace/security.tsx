import { getSay } from "@/lib/lang-server";
import Image from "next/image";
import QRCode from "qrcode";
import { beginTwofa, confirmTwofa, stopTwofa } from "@/app/[lang]/(site)/connexion/actions";
import { ActionForm } from "@/components/dons/action-form";
import { Badge, Field } from "@/components/dons/fields";
import { one } from "@/lib/db";
import { totpSetup } from "@/lib/login";
import { isStaff, type User } from "@/lib/permissions";

export async function Security({ user }: { user: User }) {
  const say = await getSay(), staff = isStaff(user), stop = staff ? say("Changer de téléphone", "Change phone") : say("Désactiver", "Turn off");
  const [secret, row] = await Promise.all([totpSetup(user.id), one<{ has: boolean }>("select password_hash is not null has from users where id = $1", [user.id])]);
  const qr = secret && (await QRCode.toDataURL(`otpauth://totp/${encodeURIComponent(`Children's Fruit:${user.email}`)}?secret=${secret}&issuer=${encodeURIComponent("Children's Fruit")}`, { width: 220, margin: 2 }));
  const password = row!.has && <Field label={say("Mot de passe actuel", "Current password")} name="current" type="password" required autoComplete="current-password" />;
  return (
    <>
      <section className="panel" id="securite"><div className="head"><h2>{say("Double authentification", "Two-step verification")}</h2><Badge status={user.twofa ? "verified" : "draft"}>{user.twofa ? say("Active", "On") : say("Inactive", "Off")}</Badge></div>
        <p>{say("À chaque connexion, un code de votre téléphone est demandé en plus. Même avec votre mot de passe, personne d'autre ne peut entrer.", "Each time you sign in, a code from your phone is also requested. Even with your password, nobody else can get in.")}</p>
        {user.twofa ? <details><summary>{stop}</summary>{staff && <p>{say("Elle est obligatoire pour l'équipe : vous l'activerez tout de suite sur le nouveau téléphone.", "It is required for the team: you will turn it on right away on the new phone.")}</p>}<ActionForm action={stopTwofa} submit={stop} button="btn btn-orange btn-sm"><Field label={say("Code de l'application, ou code de secours", "Code from the app, or backup code")} name="code" required maxLength={20} autoComplete="one-time-code" /></ActionForm></details>
          : secret && qr ? <>
            <ol><li>{say("Installez une application d'authentification, par exemple Google Authenticator.", "Install an authenticator app, for example Google Authenticator.")}</li><li>{say("Scannez cette image avec l'application, ou recopiez la clé.", "Scan this image with the app, or copy the key.")}</li><li>{say("Écrivez ici le code à 6 chiffres affiché.", "Enter the 6-digit code shown here.")}</li></ol>
            <Image src={qr} alt={say("Code à scanner avec l'application d'authentification", "Code to scan with the authenticator app")} width={220} height={220} unoptimized /><p>{say("Clé :", "Key:")} <code className="e-key">{secret.match(/.{1,4}/g)!.join(" ")}</code></p>
            <ActionForm action={confirmTwofa} submit={say("Activer", "Turn on")} once><Field label={say("Code à 6 chiffres", "6-digit code")} name="code" required maxLength={10} inputMode="numeric" autoComplete="one-time-code" /></ActionForm></>
          : <ActionForm action={beginTwofa} submit={say("Commencer", "Start")}>{password}</ActionForm>}
      </section>
    </>
  );
}
