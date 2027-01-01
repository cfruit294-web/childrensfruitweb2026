import { reply } from "@/lib/learn-text";
import { speak } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
import type { Metadata } from "next";
import Link from "@/components/link";
import { ActionForm } from "@/components/dons/action-form";
import { Field } from "@/components/dons/fields";
import { NewPassword } from "@/components/dons/passwords";
import { getUser, sha256 } from "@/lib/auth";
import { one } from "@/lib/db";
import { ROLES } from "@/lib/permissions";
import { acceptInvite, linkInvite, type Invite } from "../../connexion/actions";

export const metadata: Metadata = { title: "Invitation", robots: { index: false, follow: false }, referrer: "same-origin" };

export default async function Page({ params }: PageProps<"/[lang]/invitation/[token]">) {
  const lang = await getLang(), say = speak(lang);
  const { token } = await params;
  const [i, user] = await Promise.all([one<Invite & { exists: boolean }>("select i.*, exists (select 1 from users u where u.email = i.email) as exists from invites i where token_hash = $1 and used_at is null and expires_at > now()", [sha256(token)]), getUser()]);
  return (
    <div className="don section"><div className="container narrow-2">
      {!i ? <><h1>{say("Lien expiré", "Link expired")}</h1><p>{say("Ce lien n'est plus valable. Demandez-en un nouveau à notre équipe.", "This link is no longer valid. Ask our team for a new one.")} <Link href="/connexion">{say("Me connecter", "Sign in")}</Link></p></>
        : i.kind === "invite" && i.exists ? (
          user?.email === i.email && i.donor_id
            ? <><h1>{say("Rattacher vos dons", "Link your donations")}</h1><ActionForm action={linkInvite.bind(null, token)} submit={say("Rattacher mes dons à ce compte", "Link my donations to this account")} button="btn btn-gold" /></>
            : <><h1>{say("Vous avez déjà un compte", "You already have an account")}</h1><p><Link href="/connexion">{say("Connectez-vous", "Sign in")}</Link> {say(`avec ${i.email}, puis rouvrez ce lien.`, `with ${i.email}, then open this link again.`)}</p></>
        ) : (
          <><h1>{i.kind === "reset" ? say("Nouveau mot de passe", "New password") : say("Bienvenue chez Children's Fruit", "Welcome to Children's Fruit")}</h1>
            <p>{say("Compte :", "Account:")} <strong>{i.email}</strong>{i.kind === "invite" && ` (${reply(lang, ROLES[i.role])})`}</p>
            <ActionForm action={acceptInvite.bind(null, token)} submit={say("Valider", "Confirm")} className="panel form" button="btn btn-gold">
              {i.kind === "invite" && <Field label={say("Nom complet", "Full name")} name="name" required maxLength={120} defaultValue={i.name} autoComplete="name" />}
              <NewPassword />
            </ActionForm></>
        )}
    </div></div>
  );
}
