import Image from "next/image";
import QRCode from "qrcode";
import { beginTwofa, confirmTwofa, stopTwofa } from "@/app/(site)/connexion/actions";
import { ActionForm } from "@/components/dons/action-form";
import { Badge, Field } from "@/components/dons/fields";
import { one } from "@/lib/db";
import { totpSetup } from "@/lib/login";
import type { User } from "@/lib/permissions";

export async function Security({ user }: { user: User }) {
  const [secret, row] = await Promise.all([totpSetup(user.id), one<{ has: boolean }>("select password_hash is not null has from users where id = $1", [user.id])]);
  const qr = secret && (await QRCode.toDataURL(`otpauth://totp/${encodeURIComponent(`Children's Fruit:${user.email}`)}?secret=${secret}&issuer=${encodeURIComponent("Children's Fruit")}`, { width: 220, margin: 2 }));
  const password = row!.has && <Field label="Mot de passe actuel" name="current" type="password" required autoComplete="current-password" />;
  return (
    <>
      <section className="panel" id="securite"><div className="head"><h2>Double authentification</h2><Badge status={user.twofa ? "verified" : "draft"}>{user.twofa ? "Active" : "Inactive"}</Badge></div>
        <p>À chaque connexion, un code de votre téléphone est demandé en plus. Même avec votre mot de passe, personne d&apos;autre ne peut entrer.</p>
        {user.twofa ? <details><summary>Désactiver</summary><ActionForm action={stopTwofa} submit="Désactiver" button="btn btn-orange btn-sm"><Field label="Code de l'application, ou code de secours" name="code" required maxLength={20} autoComplete="one-time-code" /></ActionForm></details>
          : secret && qr ? <>
            <ol><li>Installez une application d&apos;authentification, par exemple Google Authenticator.</li><li>Scannez cette image avec l&apos;application, ou recopiez la clé.</li><li>Écrivez ici le code à 6 chiffres affiché.</li></ol>
            <Image src={qr} alt="Code à scanner avec l'application d'authentification" width={220} height={220} unoptimized /><p>Clé : <code className="e-key">{secret.match(/.{1,4}/g)!.join(" ")}</code></p>
            <ActionForm action={confirmTwofa} submit="Activer" once><Field label="Code à 6 chiffres" name="code" required maxLength={10} inputMode="numeric" autoComplete="one-time-code" /></ActionForm></>
          : <ActionForm action={beginTwofa} submit="Commencer">{password}</ActionForm>}
      </section>
    </>
  );
}
