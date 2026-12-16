import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

function fixture() {
  const config = {
    source: "in",
    store: "out",
    gid: 9,
    headers: ["Quando", "Código", "Relato"],
    columns: { date: "Quando", prefix: "Código", issue: "Relato" },
    noIssue: ["Não"],
    triggerOwner: "admin@example.invalid",
  };
  const rows = [
    [...config.headers],
    [new Date(), "TEST-1", "=texto"],
    [new Date(), "TEST-2", "Não"],
  ];
  const events = [["CICOM-v1"]];
  let locked = false;
  const sheet = {
    getLastColumn: () => 1,
    getLastRow: () => events.length,
    getMaxRows: () => 1000,
    getRange: (r, c, n, w) => ({
      getValues: () => events.slice(r - 1, r - 1 + n),
      setValues: (values) => {
        assert(locked);
        assert.equal(r, events.length + 1);
        assert.equal(c, 1);
        assert.equal(w, 1);
        assert.equal(values.length, n);
        for (const [v] of values) assert(v.startsWith("{"));
        events.push(...values);
      },
    }),
  };
  const account = {
    role: "Administrador",
    getEmail: () => "admin@example.invalid",
  };
  const ctx = {
    Session: { getActiveUser: () => account, getEffectiveUser: () => account },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) =>
          k === "integration" ? JSON.stringify(config) : account.role,
      }),
    },
    LockService: {
      getScriptLock: () => ({
        waitLock() {
          assert(!locked);
          locked = true;
        },
        releaseLock() {
          locked = false;
        },
      }),
    },
    SpreadsheetApp: {
      flush() {
        assert(locked);
      },
      openById: (id) =>
        id === "out"
          ? { getSheetByName: (name) => (name === "Eventos" ? sheet : null) }
          : {
              getSpreadsheetTimeZone: () => "America/Manaus",
              getSheets: () => [
                {
                  getSheetId: () => 9,
                  getDataRange: () => ({ getValues: () => rows }),
                },
              ],
            },
    },
  };
  vm.runInNewContext(readFileSync("dist/gas/Code.gs", "utf8"), ctx);
  return {
    ctx,
    rows,
    events,
    config,
    account,
    read: () => ctx.api({ action: "read" }).data,
  };
}
test("histórico e captura mantêm respostas e não duplicam defeitos", () => {
  const { ctx, rows, read, events } = fixture();
  assert.equal(ctx.importHistory_().imported, 2);
  assert.equal(ctx.capture_().imported, 0);
  assert.equal(read().faults.length, 1);
  assert.equal(
    read().checks.find((x) => x.id === "L-2").original.Relato,
    "=texto",
  );
  rows.push([new Date(), "TEST-3", "Exemplo"]);
  assert.equal(ctx.capture_().imported, 1);
  assert.equal(read().log.length, 3);
  assert.equal(events.length, 4);
});
test("bloqueia troca de origem, edição e lote parcial", () => {
  const { ctx, rows, events, config, read } = fixture();
  ctx.importHistory_();
  rows.push([new Date(), "TEST-3", ""], ["inválida", "TEST-4", ""]);
  assert.throws(() => ctx.capture_(), /linha 5/);
  assert.equal(events.length, 3);
  rows.pop();
  rows[1][2] = "Mudou";
  assert.throws(() => ctx.capture_(), /alterada/);
  rows[0][1] = "Outro";
  assert.throws(() => ctx.capture_(), /cabeçalhos/);
  config.gid = 10;
  assert.throws(read, /incompatível/);
  config.store = config.source;
  assert.throws(read, /configurada/);
});
test("servidor impõe perfil, revisão e autoria persistente", () => {
  const { ctx, account, read } = fixture();
  ctx.importHistory_();
  const cmd = {
    action: "review",
    id: "L-2",
    revision: 2,
    role: "Administrador",
    user: "outra pessoa",
  };
  account.role = "Consulta";
  assert.throws(() => ctx.api(cmd), /negado/);
  assert.throws(() => ctx.capture_(), /autorizado/);
  account.role = "Operador";
  const result = ctx.api(cmd).data;
  assert.equal(result.log[0].user, account.getEmail());
  assert.equal(read().log[0].date, result.log[0].date);
  assert.throws(() => ctx.api(cmd), /alterada/);
  assert.throws(() => ctx.api({ action: "createTask" }), /negado/);
  assert.equal(read().revision, 3);
});

test("prévia valida 177 linhas fictícias sem escrever e reconcilia o lote", () => {
  const { ctx, rows, events, read } = fixture();
  while (rows.length <= 177) rows.push([new Date(), "TEST-1", "Não"]);
  const preview = ctx.previewHistory_();
  assert.equal(preview.candidates, 177);
  assert.equal(preview.reports, 1);
  assert.equal(events.length, 1);
  assert.equal(ctx.importHistory_().imported, 177);
  assert.equal(ctx.capture_().existing, 177);
  assert.equal(read().checks.length, 177);
});

test("73 colunas preservam títulos repetidos, separam relatos e isolam linhas ambíguas", () => {
  const { ctx, rows, config, read, events } = fixture();
  const header = Array.from({ length: 73 }, (_, i) => "Campo " + i);
  header[0] = "Carimbo de data/hora";
  header[1] = "VTR";
  header[2] = "TURNO";
  header[5] = "NOME DE GUERRA";
  for (const col of [16, 26, 30, 37, 43, 54, 64])
    header[col] = "ENUMERE E DESCREVA AS ALTERAÇÕES ENCONTRADAS.";
  const row = header.map(() => "");
  row[0] = new Date();
  row[1] = "DEMO - 1234";
  row[5] = "Exemplo";
  row[16] = "Sem alterações.";
  row[17] = "COM ALTERAÇÃO";
  row[26] = "Observação A";
  row[30] = "Observação B";
  row[32] = "NÃO";
  row[41] = "CARECA";
  row[43] = "S/A";
  row[44] = "NÃO POSSUI";
  const bad = [...row];
  bad[1] = "DEMO - 1234, DEMO - 1235";
  const sample = [...row];
  sample[64] = "Documento teste";
  const unclear = [...row];
  unclear[54] = "00";
  rows.splice(0, rows.length, header, row, bad, sample, unclear);
  Object.assign(config, {
    profile: "checklist73",
    headers: header,
    sourceTimeZone: "America/Puerto_Rico",
  });
  const open = ctx.SpreadsheetApp.openById;
  ctx.SpreadsheetApp.openById = (id) => ({
    ...open(id),
    getSpreadsheetTimeZone: () => "America/Puerto_Rico",
  });
  const preview = ctx.previewHistory_();
  assert.equal(preview.total, 4);
  assert.equal(preview.candidates, 1);
  assert.equal(preview.review.length, 3);
  assert.equal(preview.reports, 3);
  assert.equal(events.length, 1);
  assert.equal(ctx.importHistory_().imported, 1);
  assert.equal(ctx.capture_().imported, 0);
  const { faults, checks } = read();
  assert.equal(checks[0].prefix, "DEMO-1234");
  assert.equal(Object.keys(checks[0].original).length, 73);
  assert.equal(new Set(faults.map((f) => f.id)).size, 3);
  assert(faults.every((f) => f.checkId === checks[0].id));
  assert.equal(
    faults.find((f) => f.category === "Ambiente interno").issue,
    "Observação B",
  );
  assert.match(
    faults.find((f) => f.category === "Sistema elétrico").issue,
    /Observação A/,
  );
  config.sourceTimeZone = "America/Manaus";
  assert.throws(() => ctx.capture_(), /fuso/);
});
