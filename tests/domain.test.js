import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import {
  change,
  allowed,
  ingest,
  recurring,
  sheetValue,
  roles,
  FEATURES,
} from "../packages/core/index.js";
import { seed } from "../apps/web/demo.js";
test("importação idempotente e separação entre relato e estado", () => {
  const db = seed(),
    v = db.vehicles[0],
    row = {
      id: "fixture",
      date: "2026-12-14",
      prefix: v.prefix,
      original: { x: "=1" },
      issue: "luz",
    };
  assert(ingest(db, row));
  assert(!ingest(db, row));
  row.original.x = "2";
  change(
    db,
    { action: "review", id: row.id },
    { role: roles[1], name: "Demo" },
  );
  assert.equal(db.checks[0].original.x, "=1");
  assert.equal(v.status, "Em operação");
  assert.equal(sheetValue(" =1"), "' =1");
});
test("recorrências exigem mesmo prefixo, categoria e relato", () => {
  const rows = seed().faults;
  assert.equal(recurring(rows).length, 1);
  assert.equal(recurring(rows.slice(1)).length, 0);
});
test("agenda e permissões", () => {
  assert.equal(FEATURES.schedule, false);
  for (const role of roles) assert(!allowed(role, "schedule"));
  assert(!allowed(roles[2], "review"));
  assert(!allowed("", "read"));
  const db = seed(),
    f = db.faults[0];
  for (const status of ["Indisponível", "Liberada"]) {
    const cmd = {
      action: "update",
      id: f.id,
      status,
      note: "teste",
      category: f.category,
    };
    assert.throws(() => change(db, cmd, { role: roles[1] }));
    change(db, cmd, { role: roles[0], name: "Demo" });
    assert.equal(
      db.vehicles[0].status,
      status === "Liberada" ? "Em operação" : status,
    );
  }
});
test("Apps Script sem autenticação, sem permissão e sem integração", () => {
  let email = "",
    role = "Consulta";
  const ctx = {
    Session: { getActiveUser: () => ({ getEmail: () => email }) },
    PropertiesService: {
      getScriptProperties: () => ({ getProperty: () => role }),
    },
  };
  vm.runInNewContext(readFileSync("dist/gas/Code.gs", "utf8"), ctx);
  assert.throws(() => ctx.api({ action: "read" }), /negado/);
  email = "demo@example.invalid";
  assert.throws(() => ctx.api({ action: "review" }), /negado/);
  role = "Administrador";
  assert.throws(() => ctx.api({ action: "schedule" }), /negado/);
  assert.throws(() => ctx.api({ action: "read" }), /configurada/);
  assert(
    !readFileSync("dist/gas/Index.html", "utf8").includes("Condutor fictício"),
  );
});
test("edição autorizada, auditável e sem alteração de situação ou prefixo", () => {
  const db = seed(),
    v = db.vehicles[0],
    prior = { ...v },
    user = { role: roles[0], name: "Demo" };
  const cmd = {
    action: "editVehicle",
    id: v.id,
    version: "0",
    prefix: "OUTRO",
    status: "Indisponível",
    model: "Novo",
    notes: "Teste",
    identification: "ABC",
  };
  for (const role of roles.slice(1))
    assert.throws(() => change(db, cmd, { role }), /negado/);
  change(db, cmd, user);
  assert.equal(v.prefix, prior.prefix);
  assert.equal(v.status, prior.status);
  assert.equal(
    db.log[0].changes.find((x) => x.label === "Modelo").before,
    prior.model,
  );
  assert.throws(() => change(db, cmd, user), /outra aba/);
  assert.throws(
    () =>
      change(
        db,
        { ...cmd, id: db.vehicles[1].id, identification: "abc" },
        user,
      ),
    /já cadastrada/,
  );
});
