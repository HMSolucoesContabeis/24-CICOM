import { createInterface } from "node:readline/promises";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  readdirSync,
} from "node:fs";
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
  const files = readdirSync(".").filter((name) =>
    /^client_secret.*\.json$/i.test(name),
  );
  if (files.length > 1)
    throw Error(
      "Deixe apenas um JSON de cliente OAuth na pasta do instalador.",
    );
  const creds = files.length
    ? resolve(files[0])
    : join(dir, "oauth-client.json");
  if (!existsSync(creds) && process.argv.includes("--custom"))
    throw Error(
      "Coloque o arquivo client_secret...json baixado do Google Cloud ao lado do instalador.",
    );
  let client;
  if (existsSync(creds)) {
    try {
      client = read(creds)?.installed;
      if (
        !client ||
        typeof client.client_id !== "string" ||
        !client.client_id.endsWith(".apps.googleusercontent.com") ||
        typeof client.client_secret !== "string" ||
        !client.client_secret ||
        !Array.isArray(client.redirect_uris) ||
        !client.redirect_uris.includes("http://localhost")
      )
        throw Error();
    } catch {
      throw Error(
        "Use o JSON original de um cliente OAuth para aplicativo de computador com retorno localhost.",
      );
    }
    console.log(
      "Cliente OAuth próprio. Confira o nome na tela de consentimento do Google.",
    );
  }
  const login =
    !existsSync(auth) ||
    (client && read(auth).tokens?.default?.client_id !== client.client_id);
  if (login) {
    console.log(
      "Selecione a conta operacional no navegador e confira as permissões do CLASP.",
    );
    run(
      [
        cli,
        "-A",
        auth,
        "login",
        "--use-project-scopes",
        ...(client ? ["--creds", creds] : []),
      ],
      dir,
    );
  }
  if (!existsSync(auth)) throw Error("Autenticação local pendente.");
  if (client && read(auth).tokens?.default?.client_id !== client.client_id)
    throw Error("O cliente autorizado não corresponde ao arquivo selecionado.");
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
