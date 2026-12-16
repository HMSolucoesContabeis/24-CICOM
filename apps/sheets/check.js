import { panel } from "./panel.js";
import { spawn } from "node:child_process";
import { serviceClient, readSource } from "./source.js";
const { SHEETS_URL, SHEETS_ACCOUNT } = process.env;
if (!SHEETS_URL || !SHEETS_ACCOUNT)
  throw Error("Defina SHEETS_URL e SHEETS_ACCOUNT no ambiente privado.");
const watch = process.argv.includes("--watch");
let phase = "identidade Google";
try {
  const client = await serviceClient(SHEETS_ACCOUNT);
  phase = "emissão de credencial temporária";
  await client.getAccessToken();
  phase = "consulta e validação da planilha";
  if (process.argv.includes("--panel")) {
    const { url } = await panel(() => readSource(client, SHEETS_URL));
    console.log(
      "Painel privado. Não compartilhe este link. Use Ctrl+C para encerrar.",
      url,
    );
    if (process.platform === "win32")
      spawn("rundll32.exe", ["url.dll,FileProtocolHandler", url]).on(
        "error",
        () => console.log("Abra o link local no navegador."),
      );
  } else
    do {
      const { summary } = await readSource(client, SHEETS_URL);
      console.log(new Date().toISOString(), summary);
      if (watch) await new Promise((resolve) => setTimeout(resolve, 300000));
    } while (watch);
} catch (err) {
  const code = err.response?.status;
  const reason = err.response?.data?.error?.details?.find(
    (d) => d.reason,
  )?.reason;
  const safe = [
    "SERVICE_DISABLED",
    "ACCESS_TOKEN_SCOPE_INSUFFICIENT",
    "IAM_PERMISSION_DENIED",
  ].includes(reason)
    ? reason
    : "";
  console.error(
    "Falha na etapa de " + phase,
    Number.isInteger(code) ? code : "",
    safe,
  );
  if (
    [
      "Cabeçalho incompatível",
      "Carimbo de envio repetido. Revise a origem.",
      "Aba ou fuso incompatível",
      "Link da aba inválido",
    ].includes(err.message)
  )
    console.error(err.message);
  process.exitCode = 1;
}
