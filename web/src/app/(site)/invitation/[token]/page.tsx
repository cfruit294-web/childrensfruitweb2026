import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/dons/action-form";
import { Field } from "@/components/dons/fields";
import { NewPassword } from "@/components/dons/passwords";
import { getUser, sha256 } from "@/lib/auth";
import { one } from "@/lib/db";
import { ROLES } from "@/lib/permissions";
import { acceptInvite, linkInvite, type Invite } from "../../connexion/actions";

export const metadata: Metadata = { title: "Invitation", robots: { index: false, follow: false }, referrer: "same-origin" };

export default async function Page({ params }: PageProps<"/invitation/[token]">) {
  const { token } = await params;
  const [i, user] = await Promise.all([one<Invite & { exists: boolean }>("select i.*, exists (select 1 from users u where u.email = i.email) as exists from invites i where token_hash = $1 and used_at is null and expires_at > now()", [sha256(token)]), getUser()]);
  return (
    <div className="don section"><div className="container narrow-2">
      {!i ? <><h1>Lien expiré</h1><p>Ce lien n&apos;est plus valable. Demandez-en un nouveau à notre équipe. <Link href="/connexion">Me connecter</Link></p></>
        : i.kind === "invite" && i.exists ? (
          user?.email === i.email && i.donor_id
            ? <><h1>Rattacher vos dons</h1><ActionForm action={linkInvite.bind(null, token)} submit="Rattacher mes dons à ce compte" button="btn btn-gold" /></>
            : <><h1>Vous avez déjà un compte</h1><p><Link href="/connexion">Connectez-vous</Link> avec {i.email}, puis rouvrez ce lien.</p></>
        ) : (
          <><h1>{i.kind === "reset" ? "Nouveau mot de passe" : "Bienvenue chez Children's Fruit"}</h1>
            <p>Compte : <strong>{i.email}</strong>{i.kind === "invite" && ` (${ROLES[i.role]})`}</p>
            <ActionForm action={acceptInvite.bind(null, token)} submit="Valider" className="panel form" button="btn btn-gold">
              {i.kind === "invite" && <Field label="Nom complet" name="name" required maxLength={120} defaultValue={i.name} autoComplete="name" />}
              <NewPassword />
            </ActionForm></>
        )}
    </div></div>
  );
}
