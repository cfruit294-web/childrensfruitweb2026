import "server-only";
import { TEAM } from "@/lib/home";
import { FACEBOOK_URL, PHONE, SITE_NAME, SITE_URL, TIKTOK_URL, YOUTUBE_URL } from "@/lib/site";

export const ORG = { "@id": `${SITE_URL}/#organisation` };
export const ABOUT = "Organisation chrétienne à but non lucratif d'Abidjan : enseignements bibliques, films et séries, vacances bibliques, mentorat des jeunes et concerts.";

const people = TEAM.map((m) => ({ "@type": "Person", name: m.name, ...(m.role && { jobTitle: m.role }), ...(m.photo && { image: SITE_URL + m.photo }) }));
const founders = people.filter((_, i) => TEAM[i].role === "Fondateur");

/** La fiche de l'organisation pour les moteurs de recherche et les assistants IA : seulement ce que le site affiche. */
export const ORGANIZATION = {
  "@type": "NGO", ...ORG, name: SITE_NAME, alternateName: "Childrensfruit", url: SITE_URL, description: ABOUT,
  logo: `${SITE_URL}/logo.webp`, image: `${SITE_URL}/accueil/partage.jpg`, slogan: "Porte ta croix et suis-moi", telephone: PHONE,
  address: { "@type": "PostalAddress", streetAddress: "Riviera", addressLocality: "Abidjan", addressCountry: "CI" },
  contactPoint: { "@type": "ContactPoint", contactType: "Contact", telephone: PHONE, url: `${SITE_URL}/partenariat`, availableLanguage: "fr" },
  ...(founders.length && { founder: founders }),
  ...(people.length && { member: people }),
  sameAs: [YOUTUBE_URL, FACEBOOK_URL, TIKTOK_URL],
};
