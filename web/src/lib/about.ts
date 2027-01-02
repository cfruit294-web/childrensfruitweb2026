import type { Say } from "@/lib/lang";

/**
 * L'histoire, la vision et la mission, d'après le texte du Fondateur.
 * Une seule source pour la page « À propos », les fiches des moteurs de recherche et /llms.txt.
 * Ce qui n'existe pas encore (école, studio, soins) s'écrit comme un but, jamais comme un service ouvert.
 */
export const FOUNDED = "2004";
export const FORMER_NAME = "Little Angel International Children's Ministry";
export const FORMER_SHORT = "LAICM";

/** Les pays où Children's Fruit mène des programmes, confirmés par le Vice-président. */
export const COUNTRIES: { code: string; name: readonly [fr: string, en: string] }[] = [
  { code: "CI", name: ["Côte d'Ivoire", "Côte d'Ivoire"] },
  { code: "LR", name: ["Liberia", "Liberia"] },
  { code: "GH", name: ["Ghana", "Ghana"] },
];
export const reach = (say: Say) => say(
  "Children's Fruit est basé à Abidjan, en Côte d'Ivoire, et mène aussi des programmes au Liberia et au Ghana. Notre ambition est mondiale : faire connaître Christ aux enfants de toute l'Afrique, puis du monde entier.",
  "Children's Fruit is based in Abidjan, Côte d'Ivoire, and also runs programmes in Liberia and Ghana. Our ambition is worldwide: to help children know Christ across Africa, and then all over the world.",
);

export const vision = (say: Say) => say("Les enfants doivent connaître Christ et marcher chaque jour avec Lui.", "Children must know Christ and walk with Him daily.");
export const mission = (say: Say) => say(
  "Nous voulons atteindre les enfants d'Afrique qui n'ont pas encore entendu la bonne nouvelle de l'amour de Dieu et du salut en Christ, par les médias et surtout par des programmes de télévision.",
  "We want to reach the unreached children in Africa with the good news of the love of God and salvation in Christ, through the media and particularly television programmes.",
);
export const history = (say: Say) => say(
  `Children's Fruit est né en ${FOUNDED} à Abidjan, en Côte d'Ivoire, dans le quartier Gobelet de Cocody, sous le nom de ${FORMER_NAME} (${FORMER_SHORT}). Rancy Kaizer et son équipe de jeunes y ont rassemblé des enfants dont les parents ne pouvaient pas couvrir les besoins.`,
  `Children's Fruit started in ${FOUNDED} in Abidjan, Côte d'Ivoire, in the Gobelet community of Cocody, as the ${FORMER_NAME} (${FORMER_SHORT}). Rancy Kaizer and his team of young people gathered children whose parents could not afford to meet their needs.`,
);

export type Question = { q: string; a: string; link: { href: string; label: string } };
export const questions = (say: Say): Question[] => [
  { q: say("Qu'est-ce que Children's Fruit ?", "What is Children's Fruit?"),
    a: say("Children's Fruit est une organisation chrétienne à but non lucratif, basée à Abidjan, en Côte d'Ivoire. Elle fait connaître Jésus-Christ aux enfants et aux jeunes par l'enseignement biblique, les vacances bibliques, les concerts, le mentorat et l'audiovisuel.", "Children's Fruit is a non-profit Christian organisation based in Abidjan, Côte d'Ivoire. It helps children and young people know Jesus Christ through Bible teaching, holiday Bible camps, concerts, mentoring and media."),
    link: { href: "/programmes", label: say("Voir nos programmes", "See our programmes") } },
  { q: say("Quand et où Children's Fruit a-t-il commencé ?", "When and where did Children's Fruit start?"), a: history(say),
    link: { href: "#histoire", label: say("Lire notre histoire", "Read our story") } },
  { q: say("Dans quels pays Children's Fruit travaille-t-il ?", "Which countries does Children's Fruit work in?"), a: reach(say),
    link: { href: "/partenariat", label: say("Nous contacter depuis votre pays", "Contact us from your country") } },
  { q: say("Qui a fondé Children's Fruit ?", "Who founded Children's Fruit?"),
    a: say("Rancy Kaizer Sr., aussi connu sous le nom de C. Stain, est le fondateur de Children's Fruit. Il est écrivain, journaliste et cinéaste, né au Liberia.", "Rancy Kaizer Sr., also known as C. Stain, is the founder of Children's Fruit. He is a writer, journalist and filmmaker, born in Liberia."),
    link: { href: "/a-propos/rancy-kaizer", label: say("Lire sa biographie", "Read his biography") } },
  { q: say("Children's Fruit a-t-il une école ?", "Does Children's Fruit run a school?"),
    a: say("Pas encore. Construire une école gratuite et de qualité pour les enfants est l'un de nos buts, et nous cherchons des partenaires pour y arriver. En attendant, nos formations bibliques en ligne sont gratuites.", "Not yet. Building a good and free school for children is one of our goals, and we are looking for partners to help us get there. In the meantime, our online Bible courses are free."),
    link: { href: "/formations", label: say("Voir les formations gratuites", "See the free courses") } },
  { q: say("Comment soutenir Children's Fruit ?", "How can I support Children's Fruit?"),
    a: say("Vous pouvez prier pour les enfants, donner de votre temps comme bénévole, devenir partenaire avec votre église ou votre organisation, ou faire un don.", "You can pray for the children, give your time as a volunteer, become a partner with your church or organisation, or make a donation."),
    link: { href: "/don", label: say("Faire un don", "Donate") } },
];
