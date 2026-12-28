import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
test("Skeleton acompanha navegação, respeita movimento reduzido e permite tentar novamente", async (t) => {
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ||
      (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  });
  t.after(() => browser.close());
  const p = await browser.newPage();
  p.setDefaultTimeout(4500);
  let release,
    calls = 0;
  const hold = new Promise((done) => (release = done));
  await p.route("https://app.invalid/**", async (route) => {
    if (route.request().url().endsWith("/painel"))
      return route.fulfill({
        contentType: "text/html",
        body: readFileSync("dist/panel-sheets/index.html", "utf8"),
      });
    if (route.request().url().endsWith("/fleet") && ++calls === 1) {
      await hold;
      return route.fulfill({ status: 503, json: {} });
    }
    return route.fulfill({
      json: {
        user: { role: "Consulta", name: "Teste" },
        data: {
          checks: [],
          faults: [],
          vehicles: [],
          tasks: [],
          log: [],
          curation: [],
        },
      },
    });
  });
  await p.goto("https://app.invalid/painel");
  await p.waitForSelector("main[aria-busy=true] .sk-ring");
  const animation = () =>
    p
      .locator(".skeleton")
      .evaluate((el) => getComputedStyle(el, "::after").animationName);
  assert.equal(await animation(), "loading-sweep");
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.click('nav [data-go="5"]');
  assert.equal(await animation(), "none");
  await p.click('nav [data-go="2"]');
  assert(await p.isVisible(".sk-table"));
  assert.equal(await p.innerText("h1"), "Checklists");
  release();
  await p.waitForSelector("#reload");
  assert.equal(await p.locator(".skeleton").count(), 0);
  await p.click("#reload");
  await p.waitForSelector("#filters");
  assert.equal(await p.innerText("h1"), "Checklists");
  assert.equal(await p.locator("main[aria-busy=true],.skeleton").count(), 0);
  assert.equal(calls, 2);
});
