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

test("sincronização exige backup válido e recusa alterações ou arquivos remotos extras", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "gas-fixture-"));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  const put = (name, data, opts) => writeFileSync(join(cwd, name), data, opts);
  mkdirSync(join(cwd, "dist/gas"), { recursive: true });
  put(
    ".clasp.json",
    JSON.stringify({ scriptId: "teste", rootDir: "dist/gas" }),
  );
  for (const name of ["Code.gs", "Index.html", "appsscript.json"])
    put("dist/gas/" + name, "{}");
  const bin = "node_modules/@google/clasp/build/src";
  mkdirSync(join(cwd, bin), { recursive: true });
  put(
    bin + "/index.js",
    `
    const {writeFileSync:put}=require("node:fs");
    if(process.argv[2]==="pull"){
      for(const name of ["Code.gs","Index.html","appsscript.json"]) put("remote/"+name,"{}");
      if(process.env.TEST_CASE==="changed") put("remote/Code.gs","alterado");
      if(process.env.TEST_CASE==="extra") put("remote/Extra.gs","{}");
    }else if(process.argv[2]==="push") put("pushed","ok");
    else process.exit(10);`,
  );
  const run = (scenario, ...args) =>
    spawnSync(process.execPath, [resolve("scripts/gas-sync.js"), ...args], {
      cwd,
      env: { ...process.env, TEST_CASE: scenario },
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
});

test("instalação local usa login isolado, baixa o backup e não envia código", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "gas setup "));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const bin = "node_modules/@google/clasp/build/src";
  mkdirSync(join(cwd, bin), { recursive: true });
  mkdirSync(join(cwd, "scripts"));
  const put = (name, data) => writeFileSync(join(cwd, name), data);
  put(".clasp.example.json", JSON.stringify({ rootDir: "dist/gas" }));
  put("scripts/build.js", "");
  put(
    "scripts/gas-sync.js",
    'require("node:child_process").execFileSync(process.execPath,[' +
      JSON.stringify(resolve("scripts/gas-sync.js")) +
      ',process.argv[2]],{stdio:"inherit"})',
  );
  put(
    bin + "/index.js",
    `
 const fs=require("node:fs");
 const args=process.argv.slice(2);
 if(args[0]==="status")process.exit(0);
 if(args[0]!=="-A")process.exit(1);
 if(args[2]==="login" && args[3]==="--use-project-scopes"){
 const key=args[4]==="--creds"?JSON.parse(fs.readFileSync(args[5])).installed.client_id:"default";
 fs.writeFileSync(args[1],JSON.stringify({tokens:{default:{client_id:key}}}));
}
 else if(args[2]==="pull" && fs.existsSync(args[1]))fs.writeFileSync("remote/appsscript.json","{}");
 else process.exit(1);`,
  );
  const run = (input, ...extra) =>
    spawnSync(process.execPath, [resolve("scripts/gas-setup.js"), ...extra], {
      cwd,
      input,
      encoding: "utf8",
    });
  assert.notEqual(run("invalid\n").status, 0);
  assert(!existsSync(join(cwd, ".clasp.json")));
  const r = run("TEST-SCRIPT-123456789012345\n");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Backup local/);
  assert.equal(run("").status, 0);
  assert.equal(readdirSync(join(cwd, ".gas-backups")).length, 2);
  assert.notEqual(run("", "--custom").status, 0);
  const filename = "client_secret_123.json";
  put(filename, JSON.stringify({ web: {} }));
  assert.notEqual(run("", "--custom").status, 0);
  put(
    filename,
    JSON.stringify({
      installed: {
        client_id: "teste.apps.googleusercontent.com",
        client_secret: "ficticio",
        redirect_uris: ["http://localhost"],
      },
    }),
  );
  const custom = run("", "--custom");
  assert.equal(custom.status, 0, custom.stderr);
  assert.doesNotMatch(custom.stdout + custom.stderr, /ficticio/);
  assert.equal(readdirSync(join(cwd, ".gas-backups")).length, 3);
});
