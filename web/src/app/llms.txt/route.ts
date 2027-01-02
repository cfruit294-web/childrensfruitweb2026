import { BLOG_CATEGORIES } from "@/lib/blog-categories";
import { FORMER_NAME, FORMER_SHORT, FOUNDED, history, mission, questions, reach, vision } from "@/lib/about";
import { loadArticles } from "@/lib/articles";
import { getCatalog } from "@/lib/catalog";
import { formatWhen, getEvents, getPrograms, getTeam } from "@/lib/home";
import { speak, to } from "@/lib/lang";
import { clip } from "@/lib/seo";
import { FACEBOOK_URL, PHONE, SITE_NAME, SITE_URL, TIKTOK_URL, YOUTUBE_URL } from "@/lib/site";
import { about } from "@/lib/structured";
import { CATEGORIES, CATEGORY_IDS } from "@/lib/video";

export const dynamic = "force-static";
export const revalidate = 3600;

// Une ligne par élément : un titre ne doit pas casser le lien.
const link = (name: string, path: string, text = "") => `- [${name.replace(/\s+/g, " ").replace(/[[\]]/g, "")}](${SITE_URL}${path})${text && ` : ${clip(text, 220)}`}`;
const section = (title: string, lines: string[]) => (lines.length ? [`## ${title}`, "", ...lines, ""] : []);

/** Résumé du site pour les assistants IA (llmstxt.org), écrit à partir du contenu publié. */
export async function GET() {
  const [{ videos, series, inCategory }, articles, programs, { upcoming, past }] = await Promise.all([getCatalog(), loadArticles(), getPrograms(), getEvents()]);
  const text = [
    `# ${SITE_NAME}`, "",
    `> ${about()}`, "",
    "Mission : former des modèles inspirants pour les générations à venir, en guidant les enfants, les adolescents et les jeunes adultes par la Parole de Dieu, le mentorat et l'audiovisuel.", "",
    "In English: Children's Fruit is a non-profit Christian organisation based in Abidjan, Côte d'Ivoire. It teaches children and young people through Bible teaching, mentoring, holiday Bible camps, concerts, and a free Christian Web TV. The whole site exists in English: add /en before any path.",
    link("English version", "/en", "Home page in English"), "",
    ...section("Histoire, vision et mission", [`- Histoire : ${history(speak("fr"))}`, `- Pays : ${reach(speak("fr"))}`, `- Vision : ${vision(speak("fr"))}`, `- Mission : ${mission(speak("fr"))}`]),
    ...section("History, vision and mission (English)", [`- History: ${history(speak("en"))}`, `- Countries: ${reach(speak("en"))}`, `- Vision: ${vision(speak("en"))}`, `- Mission: ${mission(speak("en"))}`, link("About Children's Fruit", "/en/a-propos", "Story, vision, mission, goals, team and questions")]),
    ...section("Informations", [
      `- Nom : ${SITE_NAME} (aussi écrit Childrensfruit)`,
      `- Fondation : ${FOUNDED}, sous le nom de ${FORMER_NAME} (${FORMER_SHORT})`,
      `- Site officiel : ${SITE_URL}`,
      "- Lieu : Riviera, Abidjan, Côte d'Ivoire",
      `- Téléphone : ${PHONE}`,
      `- YouTube : ${YOUTUBE_URL}`, `- Facebook : ${FACEBOOK_URL}`, `- TikTok : ${TIKTOK_URL}`,
    ]),
    ...section("Équipe", getTeam("fr").map((m) => `- ${m.name}${m.role && ` : ${m.role}`}`)),
    ...section("Pages principales", [
      link("Qui sommes-nous", "/a-propos", "Histoire depuis 2004, vision, mission, objectifs, équipe et questions fréquentes"),
      link("Rancy Kaizer Sr. (C. Stain), fondateur", "/a-propos/rancy-kaizer", "Biographie, Children's Fruit, CSTV26 et son livre The Mentor's Transparent Faith"),
      link("Programmes", "/programmes", "Toutes les activités de l'organisation"),
      link("Web TV", "/webtv", "Films, séries, enseignements et programmes pour enfants, gratuits"),
      link("Direct", "/live", "Les rencontres en direct"),
      link("Événements", "/evenements", "Concerts, vacances bibliques et rencontres"),
      link("Blog", "/blog", "Récits et articles"),
      link("Faire un don", "/don", "Annoncer un don, suivre sa vérification et recevoir une décharge"),
      link("Contact, bénévolat et partenariat", "/partenariat", "Écrire à l'équipe, devenir bénévole ou partenaire"),
    ]),
    ...section("Questions fréquentes", questions(speak("fr")).map((x) => `- ${x.q} ${x.a}`)),
    ...section("Programmes", programs.map((p) => link(p.title, `/programmes#${p.id}`, p.text))),
    ...section("Événements à venir", upcoming.map((e) => `- ${e.title} : ${formatWhen(e)}, ${e.place}`)),
    ...section("Événements passés", past.map((e) => `- ${e.title} : ${formatWhen(e)}, ${e.place}`)),
    ...section("Web TV : catégories", CATEGORY_IDS.filter((c) => inCategory(c).length).map((c) => link(CATEGORIES[c].title, `/webtv/categorie/${c}`, CATEGORIES[c].intro))),
    ...section("Web TV : séries", series.map((s) => link(s.title, s.href))),
    ...section("Web TV : vidéos", videos.map((v) => link(v.title, v.href))),
    ...section("Articles", articles.filter((a) => a.online).flatMap((a) => [
      link(a.fr.title, a.href, `${a.categories.map((c) => BLOG_CATEGORIES[c]).join(", ")}. ${a.fr.excerpt}`),
      ...(a.en ? [link(`${a.en.title} (English)`, to("en", a.href))] : []),
    ])),
  ].join("\n");
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
