// Double authentification : valeurs officielles de la norme RFC 6238
import assert from "node:assert/strict";
import { test } from "node:test";
import { base32, codeAt, fromBase32, matchStep, newSecret } from "../src/lib/totp.ts";

const secret = base32(Buffer.from("12345678901234567890"));
test("codes de la norme", () => {
  for (const [time, code] of [[59, "287082"], [1111111109, "081804"], [1234567890, "005924"], [20000000000, "353130"]]) assert.equal(codeAt(secret, Math.floor(time / 30)), code);
  assert.equal(newSecret().length, 32);
  assert.equal(fromBase32(secret).toString(), "12345678901234567890");
});
test("un code ne sert qu'une fois et expire", () => {
  assert.equal(matchStep(secret, "287082", 0, 59_000), 1);
  assert.equal(matchStep(secret, "287082", 1, 59_000), null);
  assert.equal(matchStep(secret, "287082", 0, 200_000), null);
  assert.equal(matchStep(secret, "28708", 0, 59_000), null);
});
