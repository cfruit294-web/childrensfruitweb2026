import assert from "node:assert/strict";
import { test } from "node:test";
import { weakPassword } from "../src/lib/password-rules.ts";

test("mots de passe faciles à deviner refusés, les autres acceptés", () => {
  for (const p of ["aaaaaaaaaaaa", "1234567890", "Password2026!", "MotDePasse123", "Jésus-Christ7", "azertyuiop1", "Moses.Zimay2026"]) assert.equal(weakPassword(p, ["zimay.moses@exemple.org", "Zimay Moses"]), true, p);
  for (const p of ["Essai-Solide-2026!", "mangue rivière tambour", "xK9!vT2#qLw8", "8241-9035-7716-02"]) assert.equal(weakPassword(p, ["admin@essai.test", "Admin Essai"]), false, p);
});
