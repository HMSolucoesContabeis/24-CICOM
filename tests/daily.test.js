import { shortShift } from "../apps/web/shift.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { chromium } from "playwright";
import { unzipSync } from "fflate";
import { PDFDocument } from "pdf-lib";
import { reportRecords } from "../apps/sheets/panel.js";
import { dailyVehicles } from "../apps/web/daily.js";
const date = "2025-12-25T04:00:00.000Z";
const checks = Array.from({ length: 9 }, (_, i) => ({
  id: "L-" + i,
  prefix: "S10-104" + i,
  date,
  shift: "2º TURNO ORDINÁRIO - ESCALA 2X2",
  kmInitial: 84230,
  status: "Sem relato",
}));
const vehicles = checks.map((c) => ({
  ...c,
  id: c.prefix,
  model: "S10",
  checkCount: 1,
  reportCount: 0,
}));
checks.push(
  { ...checks[0], id: "L-10", date: "2025-12-26T03:59:59.000Z" },
  { ...checks[0], id: "L-11", date: "2025-12-26T04:00:00.000Z" },
);
const faults = [
  {
    ...checks[0],
    checkId: "L-0",
    category: "Carroceria",
    issue: "CARROCERIA [CAPÔ] · COM ALTERAÇÃO · Risco na pintura",
    status: "Defeito relatado",
  },
];
const data = {
  officers: { "L-10": "Silva & Lima", "L-11": "Outro" },
  checks,
  vehicles,
  faults,
  curation: [],
  log: [],
  tasks: [],
  review: [],
  updated: date,
  summary: { total: 11, aptas: 11, revisar: 0, relatos: 1 },
};
test("KM histórico usa o primeiro envio posterior da mesma viatura mesmo após lacunas", () => {
  const db = {
    checks: [
      checks[0],
      { ...checks[9], kmInitial: 84300 },
      checks[1],
      { ...checks[10], prefix: checks[1].prefix },
    ],
    faults: [],
  };
  const read = () => dailyVehicles(db, "2025-12-25")[0];
  assert.equal(read().kmFinal, null);
  assert.equal(read().distance, null);
  db.checks.push(
    { ...checks[0], date: "2025-12-29T15:00:00.000Z", kmInitial: 84600 },
    { ...checks[0], date: "2025-12-28T13:00:00.000Z", kmInitial: 84500 },
    { ...checks[0], date: "2025-12-28T12:00:00.000Z", kmInitial: 84450 },
  );
  assert.equal(read().nextDate.slice(0, 10), "2025-12-28");
  assert.equal(read().distance, 150);
  db.checks.push({ ...checks[10], kmInitial: null });
  assert.equal(read().kmFinal, null);
  db.checks.at(-1).kmInitial = 84299;
  assert.equal(read().inconsistent, true);
  assert.equal(read().distance, null);
  db.checks.at(-1).kmInitial = 84300;
  assert.equal(read().distance, 0);
});
test("Dia da viatura respeita a meia-noite de Manaus", () => {
  const rows = dailyVehicles(data, "2025-12-25");
  assert.equal(rows.length, 10);
  assert.deepEqual(
    rows.filter((r) => r.prefix === checks[0].prefix).map((r) => r.check.id),
    ["L-10", "L-0"],
  );
  assert.equal(rows[0].reportCount, 0);
  const earlier = rows.find((r) => r.check.id === "L-0");
  assert.equal(earlier.reportCount, 1);
  assert.equal(earlier.nextDate, checks[9].date);
});
test("Painel diário pagina e baixa PDF e ZIP por dia", async (t) => {
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ||
      (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  });
  t.after(() => browser.close());
  const p = await browser.newPage({ viewport: { width: 1536, height: 1100 } });
  p.setDefaultTimeout(6000);
  p.on("pageerror", (err) => console.error(err.message));
  const requests = [];
  await p.route("https://app.invalid/**", (r) => {
    const cmd = r.request().postDataJSON()?.command;
    if (cmd?.action === "report") {
      requests.push(cmd);
      const db = {
        checks: data.checks.map((c) => ({
          ...c,
          original: Object.fromEntries(
            Array.from({ length: 73 }, (_, i) => [
              String(i + 1).padStart(2, "0") + " · Campo " + i,
              {
                2: "2º TURNO ORDINÁRIO - ESCALA 2X2",
                3: "00123456",
                4: "CB",
                5: "Silva",
                7: "1/2",
                10: "SEM ALTERAÇÃO",
                56: "COM ALTERAÇÃO",
                64: "Relato completo ".repeat(220) + "FINAL DO RELATO",
                65: "https://drive.google.com/open?id=example",
              }[i] || "",
            ]),
          ),
        })),
      };
      return r.fulfill({ json: { records: reportRecords({ db }, cmd) } });
    }
    return r.fulfill(
      r.request().url().endsWith("/painel")
        ? {
            contentType: "text/html",
            headers: {
              "Content-Security-Policy":
                "default-src 'none'; script-src 'nonce-dGVzdA=='; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'self'; frame-src blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
            },
            body: readFileSync("dist/panel-sheets/index.html", "utf8").replace(
              "<script>",
              '<script nonce="dGVzdA==">',
            ),
          }
        : { json: { user: { role: "Consulta", name: "Teste" }, data } },
    );
  });
  await p.goto("https://app.invalid/painel");
  await p.fill("#fleet-day", "2025-12-25");
  await p.waitForSelector(".daily tbody tr");
  assert.equal(await p.locator(".daily tbody tr").count(), 8);
  assert.equal(
    await p.locator(".daily th:nth-child(2)").textContent(),
    "Policial",
  );
  assert.equal(
    await p.locator(".daily td.officer").first().textContent(),
    "Silva & Lima",
  );
  assert.equal(await p.locator(".daily td.officer").nth(1).textContent(), "—");
  const shift = p.locator(".daily .shift-cell").first();
  assert.equal(await shift.textContent(), "2x2");
  assert.equal(await shift.getAttribute("title"), checks[0].shift);
  const kmCells = p.locator(
    ".daily tbody tr:first-child td:nth-child(5),.daily tbody tr:first-child td:nth-child(6)",
  );
  assert.deepEqual(await kmCells.allTextContents(), ["84.230", "0"]);
  assert.equal(
    await p
      .locator(".daily tbody tr:nth-child(3) td:nth-child(5)")
      .textContent(),
    "—",
  );
  const later = { ...checks[10], kmInitial: 84000 };
  data.checks = data.checks.map((c) => (c.id === later.id ? later : c));
  await p.click("#reload");
  await p.waitForSelector(".daily .km-warning");
  assert.equal(await p.inputValue("#fleet-day"), "2025-12-25");
  assert.deepEqual(await kmCells.allTextContents(), [
    "84.000",
    "Inconsistente",
  ]);
  await p.setViewportSize({ width: 390, height: 844 });
  assert(
    await p
      .locator(".daily")
      .evaluate((el) => el.getBoundingClientRect().right <= innerWidth),
  );
  await p.setViewportSize({ width: 1536, height: 1100 });
  await p.click('[data-turn="1"]');
  assert.equal(await p.locator(".daily tbody tr").count(), 2);
  await p.click('[data-turn="-1"]');
  const download = async (selector) =>
    (await Promise.all([p.waitForEvent("download"), p.click(selector)]))[0];
  assert.equal(requests.length, 0);
  await p.click("[data-individual]");
  await p.waitForSelector(".pdf-view iframe");
  assert.match(await p.getAttribute(".pdf-view iframe", "src"), /^blob:/);
  const pdf = await download(".pdf-view a[download]");
  await p.click('.pdf-view [aria-label="Fechar PDF"]');
  assert.equal(
    pdf.suggestedFilename(),
    "24CICOM_S10-1040_25-12-2025_23h59_L-10.pdf",
  );
  assert.equal(readFileSync(await pdf.path()).toString("ascii", 0, 4), "%PDF");
  const loaded = await PDFDocument.load(readFileSync(await pdf.path()), {
    throwOnInvalidObject: true,
  });
  assert.equal(loaded.getPageCount(), 3);
  assert.equal(loaded.context.trailerInfo.Root.generationNumber, 0);
  if (process.env.PDF_TEST) await pdf.saveAs("/tmp/matrix-test.pdf");
  const zip = await download("[data-zip]");
  const files = unzipSync(readFileSync(await zip.path()));
  assert.equal(Object.keys(files).length, 10);
  assert.equal(
    Buffer.from(files[pdf.suggestedFilename()]).toString("ascii", 0, 4),
    "%PDF",
  );
  await p.click("[data-vehicle]");
  await p.click("dialog [data-individual]");
  await p.waitForSelector(".pdf-view iframe");
  await p.keyboard.press("Escape");
  await p.waitForSelector(".pdf-view", { state: "detached" });
  assert(await p.isVisible("dialog [data-individual]"));
  await p.keyboard.press("Escape");
  await p.click('nav [data-go="2"]');
  await p.click("#results [data-individual]");
  await p.waitForSelector(".pdf-view iframe");
  assert.deepEqual(
    requests.map((x) => x.id),
    ["L-10", null, "L-10", "L-11"],
  );
});

test("PDF exige correspondência de envio e mantém os campos repetidos", () => {
  const db = {
    checks: [
      { ...checks[0], original: { "01 · Campo": "a", "02 · Campo": "b" } },
    ],
  };
  const cmd = { date: "2025-12-25", id: checks[0].id, sent: date };
  assert.deepEqual(reportRecords({ db }, { ...cmd, sent: checks[9].date }), []);
  assert.deepEqual(reportRecords({ db }, { ...cmd, date: "2025-12-26" }), []);
  assert.equal(reportRecords({ db }, cmd)[0].answers.length, 2);
});

test("Turno curto preserva a escala ou o intervalo informado", () => {
  assert.equal(shortShift("1º turno - 12 X 24"), "12x24");
  assert.equal(shortShift("2º TURNO ORDINÁRIO - ESCALA 2X2"), "2x2");
  assert.equal(shortShift("2º TURNO - SEG - 15h às 23h"), "15h às 23h");
  assert.equal(shortShift("07:30 às 15:00"), "07h30 às 15h");
  assert.equal(shortShift("Extra"), "Extra");
});
