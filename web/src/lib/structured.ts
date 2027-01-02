import "server-only";
import { COUNTRIES, FORMER_NAME, FORMER_SHORT, FOUNDED } from "@/lib/about";
import { getTeam } from "@/lib/home";
import { speak, to, type Lang } from "@/lib/lang";
import { FACEBOOK_URL, PHONE, SITE_NAME, SITE_URL, TIKTOK_URL, YOUTUBE_URL } from "@/lib/site";

export const ORG = { "@id": `${SITE_URL}/#organisation` };
const ABOUT = ["Organisation chrétienne à but non lucratif d'Abidjan : enseignements bibliques, films et séries, vacances bibliques, mentorat des jeunes et concerts.", "A non-profit Christian organisation in Abidjan: Bible teachings, films and series, holiday Bible camps, youth mentoring and concerts."] as const;
export const about = (lang: Lang = "fr") => speak(lang)(...ABOUT);

/** La fiche de l'organisation pour les moteurs de recherche et les assistants IA : seulement ce que le site affiche. */
export function organization(lang: Lang) {
  const say = speak(lang), team = getTeam(lang), founder = getTeam("fr").findIndex((m) => m.role === "Fondateur");
  const people = team.map((m) => ({ "@type": "Person", ...(m.role === team[founder]?.role && { "@id": `${SITE_URL}/a-propos/rancy-kaizer#personne`, url: SITE_URL + to(lang, "/a-propos/rancy-kaizer") }), name: m.name, ...(m.role && { jobTitle: m.role }), ...(m.photo && { image: SITE_URL + m.photo }) }));
  return {
    "@type": "NGO", ...ORG, name: SITE_NAME, alternateName: ["Childrensfruit", FORMER_NAME, FORMER_SHORT], url: SITE_URL, foundingDate: FOUNDED, foundingLocation: { "@type": "Place", name: "Cocody, Abidjan, Côte d'Ivoire" },
    areaServed: COUNTRIES.map((c) => ({ "@type": "Country", name: say(...c.name), identifier: c.code })), description: about(lang),
    logo: `${SITE_URL}/logo.webp`, image: `${SITE_URL}/accueil/partage.jpg`, slogan: say("Porte ta croix et suis-moi", "Take up your cross and follow me"), telephone: PHONE,
    address: { "@type": "PostalAddress", streetAddress: "Riviera", addressLocality: "Abidjan", addressCountry: "CI" },
    contactPoint: { "@type": "ContactPoint", contactType: "Contact", telephone: PHONE, url: SITE_URL + to(lang, "/partenariat"), availableLanguage: ["fr", "en"] },
    ...(people[founder] && { founder: [people[founder]] }),
    ...(people.length && { member: people }),
    sameAs: [YOUTUBE_URL, FACEBOOK_URL, TIKTOK_URL],
  };
}
