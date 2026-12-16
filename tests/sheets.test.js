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
