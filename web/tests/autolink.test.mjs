import assert from "node:assert/strict";
import { test } from "node:test";
import { autolink } from "../src/lib/autolink.ts";

test("relie un mot du texte, une seule fois", () => {
  const out = autolink("<p>Les vacances bibliques. Encore les vacances bibliques.</p>");
  assert.equal(out, '<p>Les <a href="/programmes#vacances-bibliques">vacances bibliques</a>. Encore les vacances bibliques.</p>');
});
test("ne touche ni titres, ni liens, ni styles, ni légendes, ni attributs", () => {
  for (const html of [
    "<h2>Faire un don</h2>", '<p><a href="/x">faire un don</a></p>', "<style>p{content:'faire un don'}</style>", "<div>faire un don</div>",
    '<p class="cf-gal-caption">faire un don</p>', '<p><img alt="faire un don" src="/a.png"></p>', "<blockquote><p>faire un don</p></blockquote>", "<p>refaire un donjon</p>",
  ]) assert.equal(autolink(html), html);
});
test("quatre liens au plus, et rien si le lien existe déjà", () => {
  const all = "<p>faire un don, mentorat, nos films, nos séries, notre mission, vacances bibliques</p>";
  assert.equal(autolink(all).match(/<a /g).length, 4);
  const has = '<p><a href="/don">Donner</a> ou faire un don</p>';
  assert.equal(autolink(has), has);
});
