import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { join, resolve, relative } from "node:path";
import assert from "node:assert/strict";

const read = (path) => readFileSync(path, "utf8");
const config = JSON.parse(read(".clasp.json"));
assert.match(config.scriptId, /^[\w-]+$/);
assert.equal(config.rootDir, "dist/gas");
const [mode, reviewed] = process.argv.slice(2);
assert(["backup", "push"].includes(mode));
const auth = resolve(".clasp-credentials/.clasprc.json");
function clasp(args, cwd = process.cwd()) {
  const options = existsSync(auth) ? ["-A", auth] : [];
  execFileSync(
    process.execPath,
    [
      resolve("node_modules/@google/clasp/build/src/index.js"),
      ...options,
      ...args,
    ],
    { cwd, stdio: "inherit" },
  );
}

function inventory(dir) {
  const names = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)))
    .sort();
  return Object.fromEntries(
    names.map((name) => [
      name,
      createHash("sha256")
        .update(readFileSync(join(dir, name)))
        .digest("hex"),
    ]),
  );
}
function backup() {
  const base = resolve(".gas-backups");
  mkdirSync(base, { recursive: true, mode: 0o700 });
  const root = mkdtempSync(
    join(base, new Date().toISOString().replaceAll(":", "-") + "-"),
  );
  const files = join(root, "remote");
  mkdirSync(files, { mode: 0o700 });
  writeFileSync(
    join(root, ".clasp.json"),
    JSON.stringify({
      scriptId: config.scriptId,
      rootDir: "remote",
      scriptExtensions: [".gs"],
      skipSubdirectories: false,
    }),
  );
  clasp(["pull"], root);
  JSON.parse(read(join(files, "appsscript.json")));
  const snapshot = { scriptId: config.scriptId, files: inventory(files) };
  writeFileSync(join(root, "snapshot.json"), JSON.stringify(snapshot, null, 2));
  console.log("Backup local", root);
  return snapshot;
}
if (mode === "backup") backup();
else {
  assert(reviewed, "Indique o caminho do backup revisado.");
  const prior = JSON.parse(read(join(reviewed, "snapshot.json")));
  assert.equal(prior.scriptId, config.scriptId);
  assert.deepEqual(prior.files, inventory(join(reviewed, "remote")));
  const local = inventory(config.rootDir);
  assert.deepEqual(Object.keys(local), [
    "Code.gs",
    "Index.html",
    "appsscript.json",
  ]);
  for (const file of Object.keys(prior.files))
    assert(
      Object.hasOwn(local, file),
      "Arquivo remoto ausente no build. Reconcilie antes de enviar: " + file,
    );
  assert.deepEqual(
    backup(),
    prior,
    "O projeto mudou. Revise o backup mais recente.",
  );
  clasp(["push"]);
  assert.deepEqual(backup().files, local, "Confira diferenças após o envio.");
}
