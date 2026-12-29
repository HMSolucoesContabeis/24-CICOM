import test from "node:test";
import assert from "node:assert/strict";
import {
  readSource,
  snapshot,
  schema,
  serviceClient,
} from "../apps/sheets/source.js";
const header = Array.from({ length: 73 }, (_, i) => "Item " + i);
header[0] = "Carimbo de data/hora";
header[1] = "VTR";
header[2] = "TURNO";
header[5] = "NOME DE GUERRA";
header[6] = "KM INICIAL";
for (const i of [16, 26, 30, 37, 43, 54, 64])
  header[i] = "ENUMERE E DESCREVA AS ALTERAÇÕES ENCONTRADAS.";
const row = [45292.5, "DEM - 1234", "A"];
row[16] = "Exemplo";
row[30] = "Exemplo B";
const hash = schema(header);
const url = "https://docs.google.com/spreadsheets/d/dummy/edit#gid=42";
test("Sheets seleciona a aba por gid e só faz leituras com horário de Manaus", async () => {
  const calls = [];
  const client = {
    request: async (opts) => {
      calls.push(opts);
      return {
        data:
          calls.length % 2
            ? {
                properties: { timeZone: "America/Puerto_Rico" },
                sheets: [
                  { properties: { sheetId: 1, title: "Outra" } },
                  { properties: { sheetId: 42, title: "D'água" } },
                ],
              }
            : { values: [header, row, [], [45293, "A, B"], ["data", "DEM-2"]] },
      };
    },
  };
  for (let i = 0; i < 2; i++) {
    const { summary, db } = await readSource(client, url, hash);
    assert.deepEqual(summary, {
      total: 3,
      aptas: 1,
      revisar: 2,
      viaturas: 1,
      comRelato: 1,
      relatos: 2,
    });
    assert.equal(db.checks[0].date, "2024-01-01T16:00:00.000Z");
    assert.equal(db.faults[0].checkId, "L-2");
  }
  assert(calls.every((c) => c.method === "GET"));
  assert(decodeURIComponent(calls[1].url).endsWith("'D''água'!A:BU"));
});
test("Sheets recusa origem externa, conta comum, alteração de esquema e carimbo duplicado", async () => {
  await assert.rejects(
    readSource({}, url.replace("docs.google.com", "example.invalid")),
    /Link/,
  );
  await assert.rejects(serviceClient("teste@example.invalid"), /Conta/);
  assert.throws(() => snapshot([header, row]), /Cabeçalho/);
  assert.throws(() => snapshot([header, row, row], hash), /repetido/);
});

test("painel local exige sessão, não grava e restringe os campos enviados", async (t) => {
  const { panel } = await import("../apps/sheets/panel.js");
  const { chromium } = await import("playwright");
  const { existsSync } = await import("node:fs");
  const cells = [...row];
  cells[5] = "PESSOA_RESTRITA";
  cells[65] = "IMAGEM_RESTRITA";
  const { server, url } = await panel(async () =>
    snapshot([header, cells], hash),
  );
  t.after(() => server.close());
  const endpoint = new URL("/snapshot", url);
  assert.equal((await fetch(endpoint)).status, 403);
  const headers = { Authorization: "Bearer " + new URL(url).hash.slice(1) };
  assert.equal(
    (await fetch(endpoint, { headers, method: "POST" })).status,
    403,
  );
  const payload = await (await fetch(endpoint, { headers })).text();
  assert.doesNotMatch(payload, /PESSOA_RESTRITA|IMAGEM_RESTRITA/);
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ||
      (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  });
  t.after(() => browser.close());
  const p = await browser.newPage();
  p.setDefaultTimeout(3000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(url);
  await p.waitForSelector(".total");
  assert.equal(new URL(p.url()).hash, "");
  assert.match(await p.innerText("main"), /Viaturas observadas/);
  assert.equal(await p.textContent(".total strong"), "1");
  await p.click(".total");
  const vehicle = await p.innerText("#results tbody");
  assert.match(vehicle, /DEM-1234/);
  assert.match(vehicle, /01\/01\/2024/);
  assert.match(vehicle, /Com relato/);
  await p.click("#results button");
  assert.doesNotMatch(await p.innerText("dialog"), /Invalid Date/);
  assert.match(await p.innerText("dialog"), /Situação operacional/);
  await p.click("#close");
  await p.click('nav [data-go="2"]');
  await p.click("#results button");
  assert.equal(await p.locator("dialog form").count(), 0);
  assert.equal(await p.evaluate(() => localStorage.length), 0);
  assert.deepEqual(errors, []);
});

test("Viaturas consolida por prefixo, separa relatos e usa o último envio válido", async () => {
  const { project } = await import("../apps/sheets/panel.js");
  const first = [...row];
  first[1] = "SPIN - 5555";
  const data = snapshot(
    [
      header,
      [45294, "SPIN-5555"],
      first,
      [45293, "VTR-45"],
      ["inválida", "SPIN-5555"],
    ],
    hash,
  );
  data.db.checks.reverse();
  const { vehicles } = project(data).data;
  assert.equal(vehicles.length, 2);
  assert.equal(vehicles[0].model, "Spin");
  assert.equal(vehicles[0].checkCount, 2);
  assert.equal(vehicles[0].reportCount, 2);
  assert.equal(vehicles[0].date, "2024-01-03T04:00:00.000Z");
  assert.equal(vehicles[0].status, "Sem relato");
  assert.equal(vehicles[1].model, "");
  assert.equal(vehicles[1].reportCount, 0);
});
test("Painel expõe somente KM inicial válido e preserva restrição do motorista", async () => {
  const { project } = await import("../apps/sheets/panel.js");
  for (const [value, want] of [
    ["84.230", 84230],
    [0, 0],
    ["", null],
    [-2, null],
    [1.234, null],
    ["texto", null],
  ]) {
    const cells = [...row];
    cells[5] = "Privado";
    cells[6] = value;
    const c = project(snapshot([header, cells], hash)).data.checks[0];
    assert.equal(c.kmInitial, want);
    assert.equal(c.driver, "Restrito");
  }
});
test("Painel institucional inclui nome de guerra por serviço e restringe os demais campos", async () => {
  const { project } = await import("../apps/sheets/panel.js");
  const rows = [45292.25, 45292.75, 45293].map((n, i) => {
    const c = [...row];
    c[0] = n;
    c[3] = "CI_PRIVADA";
    c[5] = ["Anterior", "Silva", "Lima"][i];
    return c;
  });
  const source = snapshot([header, ...rows], hash);
  assert.equal(project(source).data.officers, undefined);
  const data = project(source, { dailyOfficers: true }).data;
  assert.deepEqual(data.officers, {
    "L-2": "Anterior",
    "L-3": "Silva",
    "L-4": "Lima",
  });
  assert.doesNotMatch(JSON.stringify(data), /CI_PRIVADA/);
});
