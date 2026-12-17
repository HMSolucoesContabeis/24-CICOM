import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

test("Produção recusa banco de homologação, prévia e host alternativo", async () => {
  const build = (ref) =>
    spawnSync(
      process.execPath,
      ["scripts/preview.js", "--production", "--test"],
      {
        env: { ...process.env, CICOM_PRODUCTION_REF: ref },
      },
    );
  assert.notEqual(build("glgmgcmswpgjhochcnmc").status, 0);
  assert.notEqual(build("").status, 0);
  assert.equal(build("a".repeat(20)).status, 0);
  const code = readFileSync("dist/test-production/api/preview.js", "utf8");
  assert.doesNotMatch(code, /glgmgcmswpgjhochcnmc/);
  assert.match(code, /cicom_authorized_session/);
  const { default: handler } =
    await import("../dist/test-production/api/preview.js");
  for (const [env, host] of [
    ["production", "other.invalid"],
    ["preview", "24-cicom-producao.vercel.app"],
  ]) {
    process.env.VERCEL_ENV = env;
    let status;
    await handler(
      { headers: { host } },
      {
        setHeader() {},
        writeHead(n) {
          status = n;
          return this;
        },
        end() {},
      },
    );
    assert.equal(status, 403);
  }
});
