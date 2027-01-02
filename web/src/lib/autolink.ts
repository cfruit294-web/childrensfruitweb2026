// Liens automatiques dans le texte des articles : les mots de cette liste mènent aux pages du site.
type Rule = [words: string, href: string];

const A = "(?:'|’|&#39;|&rsquo;)";
const RULES: Record<"fr" | "en", Rule[]> = {
  fr: [
    [`Vacation Bible School|vacances bibliques|programme VBS`, "/programmes#vacances-bibliques"],
    [`concerts? (?:gospel|de louange)|louange et d${A}adoration|louange, d${A}adoration`, "/programmes#concerts-et-evenements"],
    [`mentorat|les jeunes de Children${A}s Fruit`, "/programmes#mentorat-des-jeunes"],
    [`enseignements? bibliques?|éducation chrétienne`, "/webtv/categorie/enseignements"],
    [`nos films|films? chrétiens?`, "/webtv/categorie/films"],
    [`nos séries|séries? chrétiennes?`, "/webtv/series"],
    [`devenir bénévoles?|nos bénévoles`, "/partenariat"],
    [`faire un don|vos dons`, "/don"],
    [`l${A}équipe de Children${A}s Fruit|notre mission`, "/a-propos"],
    [`l${A}histoire de Children${A}s Fruit|Little Angel International Children${A}s Ministry`, "/a-propos#histoire"],
  ],
  en: [
    [`Vacation Bible School|VBS program(?:me)?`, "/programmes#vacances-bibliques"],
    [`praise and worship|worship concerts?`, "/programmes#concerts-et-evenements"],
    [`Children${A}s Fruit youth|young people of Children${A}s Fruit`, "/programmes#mentorat-des-jeunes"],
    [`Children${A}s Fruit team`, "/a-propos"],
    [`(?:story|history) of Children${A}s Fruit|Little Angel International Children${A}s Ministry`, "/a-propos#histoire"],
    [`Bible teachings?|Christian education`, "/webtv/categorie/enseignements"],
    [`youth mentoring|mentorship`, "/programmes#mentorat-des-jeunes"],
    [`our films|Christian films?`, "/webtv/categorie/films"],
  ],
};
const MAX = 4;
const VOID = /^(?:img|br|hr|input|source|wbr|meta|link)$/;
// Jamais de lien dans un lien, un titre, une citation, une légende ou un encadré de couleur.
const CLOSED = /^(?:a|h[1-6]|style|script|figcaption|blockquote|button|summary|label)$/;

/** Chaque destination une seule fois, quatre liens au plus, seulement dans les paragraphes et les listes. */
export function autolink(html: string, lang: "fr" | "en" = "fr"): string {
  const rules = RULES[lang]
    .filter(([, href]) => !html.includes(`href="${href}"`))
    .map(([words, href]) => ({ find: new RegExp(`(?<![\\p{L}\\p{N}])(?:${words})(?![\\p{L}\\p{N}])`, "iu"), href }));
  const stack: { tag: string; text: boolean; closed: boolean }[] = [];
  let count = 0;
  // Le contenu de <style> et <script> est pris en un bloc : il n'est jamais modifié.
  return html.replace(/<(style|script)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->|<\/?([a-z][a-z0-9]*)\b[^>]*>|[^<]+/gi, (part, block, name) => {
    if (block || part.startsWith("<!--")) return part;
    if (name) {
      const tag = String(name).toLowerCase();
      if (part.startsWith("</")) {
        const at = stack.findLastIndex((s) => s.tag === tag);
        if (at >= 0) stack.length = at;
      } else if (!VOID.test(tag) && !part.endsWith("/>")) {
        const up = stack.at(-1);
        stack.push({ tag, text: Boolean(up?.text) || tag === "p" || tag === "li", closed: Boolean(up?.closed) || CLOSED.test(tag) || /class="[^"]*(?:caption|ticket|badge|person)/.test(part) });
      }
      return part;
    }
    const here = stack.at(-1);
    if (!here?.text || here.closed) return part;
    let out = part, from = 0;
    while (count < MAX) {
      const next = rules
        .map((rule) => ({ rule, m: rule.find.exec(out.slice(from)) }))
        .filter((x) => x.m)
        .sort((a, b) => a.m!.index - b.m!.index)[0];
      if (!next) break;
      const start = from + next.m!.index, words = next.m![0];
      const link = `<a href="${next.rule.href}">${words}</a>`;
      out = out.slice(0, start) + link + out.slice(start + words.length);
      from = start + link.length;
      rules.splice(rules.indexOf(next.rule), 1);
      count++;
    }
    return out;
  });
}
