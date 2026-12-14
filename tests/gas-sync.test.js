import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  writeFileSync,
  readdirSync,
  existsSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

test(
  "sincronização exige backup válido e recusa alterações ou arquivos remotos extras",
  { skip: process.platform === "win32" },
  (t) => {
    const cwd = mkdtempSync(join(tmpdir(), "gas-fixture-"));
    t.after(() => rmSync(cwd, { force: true, recursive: true }));
    const put = (name, data, opts) =>
      writeFileSync(join(cwd, name), data, opts);
    mkdirSync(join(cwd, "dist/gas"), { recursive: true });
    put(
      ".clasp.json",
      JSON.stringify({ scriptId: "teste", rootDir: "dist/gas" }),
    );
    for (const name of ["Code.gs", "Index.html", "appsscript.json"])
      put("dist/gas/" + name, "{}");
    put(
      "clasp",
      `#!/bin/sh
set -eu
case "$1" in
pull)
  for name in Code.gs Index.html appsscript.json; do printf '{}' > "remote/$name"; done
  if [ "$TEST_CASE" = changed ]; then printf 'alterado' > remote/Code.gs; fi
  if [ "$TEST_CASE" = extra ]; then printf '{}' > remote/Extra.gs; fi
  ;;
push) touch pushed ;;
*) exit 10 ;;
esac
`,
      { mode: 0o700 },
    );
    const run = (scenario, ...args) =>
      spawnSync(process.execPath, [resolve("scripts/gas-sync.js"), ...args], {
        cwd,
        env: { PATH: cwd + ":/usr/bin:/bin", TEST_CASE: scenario },
        encoding: "utf8",
      });
    const backup = (scenario) => {
      const r = run(scenario, "backup");
      assert.equal(r.status, 0, r.stderr);
      return r.stdout.trim().split("Backup local ")[1];
    };
    const prior = backup("normal");
    assert.match(run("changed", "push", prior).stderr, /projeto mudou/);
    assert.match(
      run("extra", "push", backup("extra")).stderr,
      /Arquivo remoto ausente/,
    );
    assert(!existsSync(join(cwd, "pushed")));
    const result = run("normal", "push", prior);
    assert.equal(result.status, 0, result.stderr);
    assert(existsSync(join(cwd, "pushed")));
    assert.equal(readdirSync(join(cwd, ".gas-backups")).length, 5);
  },
);
