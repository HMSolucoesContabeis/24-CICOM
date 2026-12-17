import { test } from "node:test";
import assert from "node:assert/strict";
import { candidates, curate } from "../apps/sheets/curation.js";
import { pendingCount } from "../apps/web/curation.js";
import { project } from "../apps/sheets/panel.js";
import { chromium } from "playwright";
import { readFileSync, existsSync } from "node:fs";
const fault = (i, issue = "Lâmpada apagada") => ({
  id: "f" + i,
  checkId: "L-" + i,
  prefix: "TEST-1",
  category: "Elétrica",
  date: new Date(Date.UTC(2026, 1, i, 12)).toISOString(),
  issue,
  status: "Defeito relatado",
});
const reports = [fault(1), fault(2, "lampada  APAGADA."), fault(3, "Porta")];
const review = [
  { line: 8, reasons: ["Data de envio inválida"], fingerprint: "x" },
];
test("Agrupa apenas relatos equivalentes de checklists distintos e inconsistências", () => {
  for (const text of ["OK", "Sem defeitos.", "Sem alterações", "Normal"])
    assert.equal(candidates([fault(1, text), fault(2, text)], []).length, 0);
  const items = candidates(reports, review);
  assert.equal(items.length, 2);
  assert.equal(items[0].sources.length, 2);
  assert.equal(items[1].kind, "review");
  for (const other of [
    fault(1),
    { ...fault(2), prefix: "TEST-2" },
    { ...fault(2), category: "Outra" },
  ])
    assert.equal(candidates([fault(1), other], []).length, 0);
  assert.equal(
    candidates(
      reports.map((r, i) => ({ ...r, checkId: "L-" + (i + 10) })),
      [],
    )[0].signature,
    items[0].signature,
  );
});
test("Decisão não copia texto, rejeita conflito e volta à análise com novo relato", async () => {
  const data = { curation: candidates(reports, []) };
  const item = data.curation[0];
  const cmd = {
    id: item.id,
    signature: item.signature,
    version: 0,
    decision: "Resolvida",
  };
  const event = {
    id: item.id,
    signature: item.signature,
    status: cmd.decision,
    revision: 1,
  };
  assert(
    await curate(data, cmd, async (payload) => {
      assert(!JSON.stringify(payload).includes("TEST-1"));
      assert.deepEqual(Object.keys(payload.change_in).sort(), [
        "decision",
        "id",
        "revision",
        "signature",
      ]);
      return { events: [event] };
    }),
  );
  assert.equal(pendingCount(data), 0);
  assert.equal(
    await curate(data, cmd, async () => ({ conflict: true })),
    false,
  );
  const next = { curation: candidates([...reports, fault(4)], []) };
  assert.equal(await curate(next, cmd, () => assert.fail()), false);
  await curate(next, null, async () => ({ events: [event] }));
  assert.equal(pendingCount(next), 1);
  assert.equal(next.curation[0].history.length, 1);
  assert(next.curation[0].updated);
});
test("Dashboard abre fila, confirma, resolve e reabre sem escrever na origem", async (t) => {
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  });
  t.after(() => browser.close());
  const p = await browser.newPage();
  p.setDefaultTimeout(4500);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const events = [];
  await p.route("https://app.invalid/**", async (route) => {
    if (route.request().url().endsWith("/painel"))
      return route.fulfill({
        contentType: "text/html",
        body: readFileSync("dist/panel-sheets/index.html", "utf8"),
      });
    if (!route.request().url().endsWith("/fleet"))
      return route.fulfill({ json: {} });
    const snapshot = project({
      db: { checks: [], faults: reports },
      review,
      summary: { aptas: 3, total: 4, revisar: 1, relatos: 3 },
    });
    await curate(
      snapshot.data,
      route.request().postDataJSON().command,
      async ({ change_in: x }) => {
        if (x)
          events.unshift({
            ...x,
            status: x.decision,
            revision: x.revision + 1,
            date: new Date().toISOString(),
            user: "Você",
          });
        return { events };
      },
    );
    return route.fulfill({ json: snapshot });
  });
  await p.goto("https://app.invalid/painel");
  await p.locator(".queue-card button").first().click();
  assert.equal(await p.locator(".queue tbody tr").count(), 2);
  for (const label of ["Confirmar", "Resolver", "Reabrir", "Descartar"]) {
    await p
      .locator(".queue tr")
      .filter({ hasText: "TEST-1" })
      .getByText("Abrir")
      .click();
    await p.getByRole("button", { name: label, exact: true }).click();
    await p.locator("dialog").waitFor({ state: "hidden" });
  }
  assert.equal(events.length, 4);
  assert.equal(await p.locator("#bell sup").innerText(), "1");
  await p.setViewportSize({ width: 360, height: 800 });
  await p.locator("#bell").click();
  assert.equal(await p.locator(".queue tbody tr").count(), 1);
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  assert.deepEqual(errors, []);
});
