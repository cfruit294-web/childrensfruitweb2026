import type { Lang } from "@/lib/learn-text";

export type CertificateStatus = "pending_founder" | "pending_president" | "approved" | "issued" | "rejected" | "correction" | "revoked";
/** Pour l'équipe : [couleur, texte]. */
export const CERTIFICATE_STATES: Record<CertificateStatus, [badge: string, label: string]> = {
  pending_founder: ["submitted", "Attend le Fondateur"], pending_president: ["submitted", "Attend le Vice-président"], approved: ["accepted", "Approuvé, à délivrer"],
  issued: ["verified", "Délivré"], correction: ["proof_submitted", "Correction demandée"], rejected: ["rejected", "Refusé"], revoked: ["cancelled", "Révoqué"],
};
/** Pour l'étudiant, avec des mots simples. */
export const MY_STATES: Record<CertificateStatus, [badge: string, label: string, help: string]> = {
  pending_founder: ["submitted", "En attente", "Le Fondateur doit donner son accord."], pending_president: ["submitted", "En attente", "Le Fondateur est d'accord. Le Vice-président doit donner le sien."],
  approved: ["accepted", "Approuvé", "Les deux accords sont donnés. Votre certificat sera bientôt prêt."], issued: ["verified", "Délivré", "Vous pouvez le télécharger."],
  correction: ["proof_submitted", "En correction", "Vérifiez votre nom ci-dessus. Notre équipe s'occupe de la suite."], rejected: ["rejected", "Refusé", "Contactez notre équipe pour en connaître la raison."], revoked: ["cancelled", "Révoqué", "Ce certificat n'est plus valable. Contactez notre équipe."],
};
export const DECISIONS = { approve: "Approuver", correct: "Demander une correction", reject: "Refuser" } as const;
export const DECIDED = { approve: "Approuvé", correct: "Correction demandée", reject: "Refusé", revoke: "Révoqué" } as const;

export const SLOTS = ["founder", "child_protection", "administrator"] as const;
export type Slot = (typeof SLOTS)[number];
export const SLOT_TITLES: Record<Slot, Record<Lang, string>> = {
  founder: { fr: "Fondateur", en: "Founder" }, child_protection: { fr: "Protection des droits de l'enfant", en: "Child Rights Protection" }, administrator: { fr: "Administrateur", en: "Administrator" },
};

export const COLORS = { gold: "Bleu et or", green: "Vert et or" } as const;
type Texts = { title: string; intro: string; body: string };
export type CertificateModel = { color: keyof typeof COLORS } & Record<Lang, Texts>;
export const NAME_NOTICE = "Votre nom complet sera utilisé pour générer vos certificats officiels Children's Fruit. Veuillez vérifier son orthographe.";
