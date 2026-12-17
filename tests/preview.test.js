import { test } from "node:test";
import { createServer } from "node:http";
import { once } from "node:events";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
test("Prévia sem cookie abre login e redireciona o painel sem consultar o banco", async (t) => {
  execFileSync(process.execPath, ["scripts/preview.js"]);
  const { default: preview } = await import("../dist/preview/api/preview.js");
  Object.assign(process.env, {
    VERCEL_ENV: "preview",
    CICOM_KEY: "sb_publishable_test",
    CICOM_GATE: "a".repeat(64),
    CICOM_SEAL: "b".repeat(64),
  });
  const server = createServer(preview).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  process.env.VERCEL_URL = "127.0.0.1:" + server.address().port;
  const base = "http://" + process.env.VERCEL_URL + "/api/preview?route=";
  for (const p of ["", "client.js", "style.css", "painel"]) {
    const r = await fetch(base + p, { redirect: "manual" });
    assert.equal(r.status, p === "painel" ? 303 : 200);
    if (!p) assert.match(await r.text(), /client.js/);
  }
  const r = await fetch(base + "session", {
    method: "POST",
    headers: {
      Origin: "https://" + process.env.VERCEL_URL,
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  assert.equal(r.status, 401);
});
test("Prévia restringe rotas, origens, enquadramento e cache", async (t) => {
  const { default: preview } = await import("../dist/preview/api/preview.js");
  const server = createServer(preview).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  process.env.VERCEL_URL = "127.0.0.1:" + server.address().port;
  const base = "http://" + process.env.VERCEL_URL;
  const r = await fetch(base);
  assert.equal(r.headers.get("x-frame-options"), "DENY");
  assert.match(r.headers.get("x-robots-tag"), /noindex/);
  assert.match(r.headers.get("cache-control"), /no-store/);
  assert.match(r.headers.get("strict-transport-security"), /max-age/);
  assert.equal((await fetch(base + "/fleet")).status, 405);
  assert.equal((await fetch(base + "/unknown")).status, 404);
  assert.equal(
    (
      await fetch(base + "/login", {
        method: "POST",
        headers: {
          Origin: "https://example.invalid",
          "Content-Type": "application/json",
        },
        body: "{}",
      })
    ).status,
    403,
  );
});
