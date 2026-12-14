import { createInterface } from "node:readline/promises";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, join } from "node:path";

const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const save = (file, value, flag = "w") =>
  writeFileSync(file, JSON.stringify(value, null, 2), { mode: 0o600, flag });
const cli = resolve("node_modules/@google/clasp/build/src/index.js");
const run = (args, cwd = process.cwd()) =>
  execFileSync(process.execPath, args, { cwd, stdio: "inherit" });
async function setup() {
  const local = ".clasp.json";
  if (!existsSync(local)) {
    const input = createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    let scriptId;
    try {
      scriptId = (
        await input.question("Cole o ID do Apps Script e pressione Enter: ")
      ).trim();
    } finally {
      input.close();
    }
    if (!/^[\w-]{20,150}$/.test(scriptId) || scriptId.startsWith("SUBSTITUA_"))
      throw Error("ID inválido. Use somente o ID do script.");
    save(local, { ...read(".clasp.example.json"), scriptId }, "wx");
  }
  const cfg = read(local);
  if (
    cfg.rootDir !== "dist/gas" ||
    !/^[\w-]{20,150}$/.test(cfg.scriptId) ||
    cfg.scriptId.startsWith("SUBSTITUA_")
  )
    throw Error("Confira .clasp.json.");
  console.log("Projeto selecionado", cfg.scriptId);
  run(["scripts/build.js"]);
  run([cli, "status"]);
  const dir = resolve(".clasp-credentials");
  const auth = join(dir, ".clasprc.json");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  save(join(dir, ".clasp.json"), { scriptId: cfg.scriptId, rootDir: "." });
  save(join(dir, "appsscript.json"), {
    timeZone: "America/Manaus",
    runtimeVersion: "V8",
    oauthScopes: [
      "https://www.googleapis.com/auth/script.projects",
      "https://www.googleapis.com/auth/userinfo.email",
    ],
  });
  if (!existsSync(auth)) {
    console.log(
      "Selecione a conta operacional no navegador e confira as permissões do CLASP.",
    );
    run([cli, "-A", auth, "login", "--use-project-scopes"], dir);
  }
  if (!existsSync(auth)) throw Error("Autenticação local pendente.");
  run(["scripts/gas-sync.js", "backup"]);
}
setup().catch((err) => {
  console.error(
    err.status
      ? "Confira o acesso ao projeto e a API em https://script.google.com/home/usersettings"
      : err.message,
  );
  process.exitCode = 1;
});
