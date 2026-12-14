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
