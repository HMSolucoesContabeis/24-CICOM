import test from "node:test";
import assert from "node:assert/strict";
import { describe, summarize } from "../apps/web/summary.js";
test("Sintético mantém observações e indica pneus carecas", () => {
  assert.deepEqual(
    describe(
      "PNEUS [DIANTEIRO] · CARECA · PNEUS [TRASEIRO] · COM ALTERAÇÃO · Verificar · urgente",
    ),
    { items: "Dianteiro (careca), traseiro", note: "Verificar · urgente" },
  );
  assert.equal(
    describe("Farol esquerdo apagado").note,
    "Farol esquerdo apagado",
  );
});
test("Consolidação respeita viatura, categoria, descrição, situação e data mais recente", () => {
  const r = {
    prefix: "A",
    category: "Motor",
    issue: "Ruído",
    date: "2026-01-01",
    status: "Aberto",
  };
  const result = summarize([
    r,
    { ...r, date: "2026-02-01" },
    { ...r, prefix: "B" },
    { ...r, category: "Freio" },
    { ...r, status: "Liberada" },
    { ...r, issue: "Ruído leve" },
  ]);
  assert.equal(result.size, 2);
  assert.equal(result.get("A").size, 4);
  const latest = [...result.get("A").values()][0];
  assert.equal(latest.count, 2);
  assert.equal(latest.date, "2026-02-01");
});
import { gridSummary } from "../apps/web/summary.js";
test("Prévia prioriza observação, conta categorias e mantém componente sem nota", () => {
  const raw = "Carroceria — CARROCERIA [CAPÔ] · COM ALTERAÇÃO";
  assert.deepEqual(gridSummary(raw), {
    category: "Carroceria",
    text: "Capô",
    extra: 0,
  });
  assert.deepEqual(
    gridSummary(
      raw +
        " | Ambiente interno — AMBIENTE INTERNO [BANCO] · COM ALTERAÇÃO · Estofamento rasgado",
    ),
    { category: "Ambiente interno", text: "Estofamento rasgado", extra: 1 },
  );
  assert.equal(gridSummary("Farol apagado").text, "Farol apagado");
});
