import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { exposed } from "../apps/access/password-check.js";
import { responseRing } from "../apps/web/charts.js";
test("Consulta de vazamentos envia só o prefixo, ignora preenchimento e recusa resposta inválida", async () => {
  const pw = "fixture-only-password";
  const digest = createHash("sha1").update(pw).digest("hex").toUpperCase();
  for (const count of [0, 4]) {
    assert.equal(
      await exposed(pw, async (url, options) => {
        assert.equal(
          url,
          "https://api.pwnedpasswords.com/range/" + digest.slice(0, 5),
        );
        assert.equal(options.headers["Add-Padding"], "true");
        assert(!options.body);
        return new Response(digest.slice(5) + ":" + count + "\r\n");
      }),
      count > 0,
    );
  }
  await assert.rejects(exposed(pw, async () => new Response("error")));
  await assert.rejects(
    exposed(pw, async () => new Response("", { status: 503 })),
  );
});
test("Gráfico calcula somente respostas incluídas e em revisão", () => {
  const ring = responseRing({
    total: 224,
    aptas: 220,
    revisar: 4,
    relatos: 373,
  });
  assert.match(ring, /98,2%/);
  assert.equal(ring.match(/<circle/g).length, 2);
  assert.doesNotMatch(
    responseRing({ total: 0, aptas: 0, revisar: 0 }),
    /NaN|Infinity/,
  );
  assert.match(responseRing({ total: 1, aptas: 1, revisar: 0 }), /100%/);
});
import { randomBytes } from "node:crypto";
import { seal, open } from "../scripts/backup.js";
test("Backup rejeita adulteração, truncamento e chave incorreta", () => {
  const key = randomBytes(32),
    text = Buffer.from("fixture"),
    enc = seal(text, key);
  assert.deepEqual(open(enc, key), text);
  assert.throws(() => open(enc, randomBytes(32)));
  assert.throws(() => open(enc.subarray(0, -1), key));
  enc[35] ^= 1;
  assert.throws(() => open(enc, key));
});

import { staging } from "../apps/access/hml.js";
import { once } from "node:events";
test("Cadastro e troca rejeitam senha vazada antes do Auth e preservam o código de recuperação", async (t) => {
  let calls = 0,
    checks = 0;
  const server = staging(
    "sb_publishable_test",
    async () => {
      calls++;
      throw Error();
    },
    null,
    "a".repeat(64),
    {
      passwordCheck: async () => {
        checks++;
        return true;
      },
    },
  ).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const origin = "http://localhost:" + server.address().port;
  for (const path of ["register", "reset"]) {
    const r = await fetch(origin + "/" + path, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "test@example.invalid",
        password: "unlikely-fixture",
        code: "123456",
      }),
    });
    assert.equal(r.status, 400);
    assert.match((await r.json()).error, /vazamentos/);
  }
  assert.equal(calls, 0);
  assert.equal(checks, 2);
});
