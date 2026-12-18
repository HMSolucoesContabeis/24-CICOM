import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { existsSync } from "node:fs";
test("fluxos de administração e responsividade", async (t) => {
  const server = createServer((req, res) => {
    res.setHeader("Content-Type", "text/html");
    res.end(
      readFileSync(
        req.url === "/gas" ? "dist/gas/Index.html" : "dist/demo/index.html",
      ),
    );
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const url = "http://127.0.0.1:" + server.address().port;
  const b = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ||
      (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  });
  t.after(() => b.close());
  const p = await b.newPage(),
    errors = [];
  p.setDefaultTimeout(2500);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(url);
  await p.waitForSelector(".total");
  await p.evaluate(() => document.fonts.ready);
  assert(
    await p.evaluate(() =>
      Array.from(document.fonts).some(
        (face) =>
          face.family.includes("IBM Plex Sans") && face.status === "loaded",
      ),
    ),
  );
  for (const selector of ["header", "aside"]) {
    assert.equal(
      await p
        .locator(selector)
        .evaluate((el) => getComputedStyle(el).backgroundColor),
      "rgb(20, 45, 76)",
    );
  }
  const menu = p.locator("#menu");
  const sidebar = p.locator("aside");
  for (const width of [1440, 1024, 390]) {
    await p.setViewportSize({ width, height: 450 });
    const position = await menu.boundingBox();
    if (width <= 960) await menu.click();
    assert.deepEqual(await menu.boundingBox(), position);
    assert(
      await sidebar.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
        return (
          el.scrollTop > 0 && getComputedStyle(el).scrollbarWidth === "none"
        );
      }),
    );
    if (width > 960)
      assert.equal(
        position.x + position.width / 2,
        (await sidebar.boundingBox()).width - 32,
      );
    await menu.click();
    if (width > 960) {
      const closed = await menu.boundingBox();
      assert.equal(
        closed.x + closed.width / 2,
        (await sidebar.boundingBox()).width / 2,
      );
      assert.equal(closed.y, position.y);
      assert(await p.locator(".brand").isHidden());
      await menu.click();
      assert.deepEqual(await menu.boundingBox(), position);
    }
  }
  const nav = (i) => p.click('nav [data-go="' + i + '"]');
  assert.equal(await p.locator("nav button").count(), 6);
  for (const width of [2560, 1920, 1366, 1024, 768, 390, 320]) {
    await p.setViewportSize({ width, height: 900 });
    for (const i of [0, 1, 2, 3, 4, 5]) {
      if (width <= 960) await p.click("#menu");
      await nav(i);
      if (i === 0) {
        assert(
          await p
            .locator(".wide .scroll")
            .evaluate((el) => el.scrollWidth <= el.clientWidth),
          "Ocorrências em " + width,
        );
      }
      assert.equal(
        await p.textContent("h1"),
        [
          "Visão geral",
          "Viaturas",
          "Checklists",
          "Defeitos",
          "Relatórios",
          "Configurações",
        ][i],
      );
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        width + " / " + i,
      );
    }
  }
  await p.setViewportSize({ width: 1380, height: 950 });
  await nav(4);
  await p.click("#more");
  for (const period of ["week", "month"]) {
    await p.click(`[data-days="${period}"]`);
    const start = new Date(await p.inputValue("[name=start]"));
    const end = new Date(await p.inputValue("[name=end]"));
    assert(start <= end);
    if (period === "week") {
      assert.equal(start.getUTCDay(), 1);
      assert(end - start < 7 * 86400000);
    } else {
      assert.equal(start.getUTCDate(), 1);
      assert.equal(start.getUTCMonth(), end.getUTCMonth());
    }
  }
  await p.click('[data-days="7"]');
  await p.click("#more");
  assert.equal(await p.textContent("#more span"), "2");
  assert(await p.isHidden("#advanced"));
  await p.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  assert.match(await p.textContent(".p4-title"), /Relatório Semanal P4/);
  assert.equal(await p.locator(".print-summary col").count(), 4);
  await p.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  assert.equal(await p.locator(".print-summary").count(), 0);
  await p.selectOption("#format-print", "full");
  const filteredCount = await p.locator("#results .scroll tbody tr").count();
  await p.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await p.emulateMedia({ media: "print" });
  assert(await p.isHidden("#filters"));
  assert(await p.isHidden("header"));
  assert(await p.isHidden("#results .scroll"));
  assert(await p.isVisible(".analytical"));
  assert.match(
    await p.textContent(".analytical thead"),
    /Relatório Analítico P4.*De .*Até/s,
  );
  assert.equal(await p.locator(".analytical tbody tr").count(), filteredCount);
  assert.equal(await p.locator(".analytical col").count(), 4);
  await p.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await p.emulateMedia({ media: "screen" });
  const total = await p.locator("#results tbody tr").count();
  const [download] = await Promise.all([
    p.waitForEvent("download"),
    p.click("#export"),
  ]);
  assert.match(
    download.suggestedFilename(),
    /^defeitos-\d{4}-\d{2}-\d{2}\.csv$/,
  );
  const text = readFileSync(await download.path(), "utf8");
  assert(text.startsWith("\ufeffRegistro;Viatura;Data (Manaus)"));
  const lines = text.trim().split("\r\n");
  assert.equal(lines.length - 1, total);
  for (const [format, name] of [
    ["summary", "sintetico"],
    ["full", "analitico"],
  ]) {
    await p.selectOption("#format-print", format);
    const [file] = await Promise.all([
      p.waitForEvent("download"),
      p.click("#excel"),
    ]);
    assert(file.suggestedFilename().startsWith("P4-" + name + "-"));
    assert(file.suggestedFilename().endsWith(".xlsx"));
    assert.equal(
      readFileSync(await file.path())
        .subarray(0, 2)
        .toString(),
      "PK",
    );
  }
  await nav(0);
  assert.equal(await p.locator(".ring circle").count(), 3);
  assert.equal(await p.locator(".columns button").count(), 7);
  assert.match(await p.innerText(".chart-key"), /Média diária/);
  await p.click("#goal");
  await p.fill("#goal-form input", "18");
  await p.click("#goal-form .primary");
  assert.match(await p.innerText(".chart-key"), /Meta diária\s+18/);
  await p.selectOption("#period", "14");
  assert.equal(await p.locator(".columns button").count(), 14);
  assert.equal(await p.textContent(".chart-key b"), "18");
  await p.click("#goal");
  await p.click("#average");
  assert.match(await p.innerText(".chart-key"), /Média diária/);
  const column = p.locator(".columns button").first();
  const count = Number(await column.locator("b").textContent());
  await column.click();
  assert.equal(await p.locator("#results tbody tr").count(), count);
  assert.equal(
    await p.inputValue("[name=start]"),
    await p.inputValue("[name=end]"),
  );
  await nav(0);
  await p.click('[data-repeat="sim"]');
  assert.equal(await p.locator("#results tbody tr").count(), 1);
  await nav(1);
  await p.fill("[name=q]", "xxxx");
  await p.waitForSelector(".empty");
  await p.click("#add");
  await p.fill("#save [name=prefix]", "!!");
  await p.click("#save button");
  await p.waitForSelector("[role=alert]");
  await p.fill("#save [name=prefix]", "TESTE-01");
  await p.fill("[name=notes]", "<img src=x onerror=alert(1)>");
  await p.click("#save button");
  await p.waitForSelector("dialog", { state: "hidden" });
  assert.equal(await p.locator("td img").count(), 0);
  await p.reload();
  await nav(1);
  await p.fill("[name=q]", "TESTE-01");
  assert.equal(await p.locator("#results tbody tr").count(), 1);
  await p.click("td button");
  await p.click("[data-edit]");
  await p.fill("[name=identification]", "INTERNO-01");
  await p.click("#save button");
  await p.waitForSelector("dialog article");
  assert.match(await p.innerText("dialog article"), /INTERNO-01/);
  await p.click("#close");
  await p.fill("[name=q]", "DEMO-01");
  await p.locator("td button").first().click();
  await p.locator("[data-record]").first().click();
  await p.click("[data-return]");
  await p.click("#close");
  await nav(2);
  await p.selectOption("[name=status]", "Pendente");
  assert.equal(await p.locator("#results tbody tr").count(), 5);
  await p.locator("td button").first().click();
  for (const width of [390, 1280]) {
    await p.setViewportSize({ width, height: 650 });
    const panel = p.locator("dialog");
    await panel.evaluate((el) => (el.scrollTop = 0));
    const close = await p.locator("#close").boundingBox();
    assert(
      await panel.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
        return (
          el.scrollTop > 0 &&
          el.scrollWidth === el.clientWidth &&
          getComputedStyle(el).scrollbarWidth === "none" &&
          getComputedStyle(el.querySelector("dd")).fontSize === "13px"
        );
      }),
    );
    assert.deepEqual(await p.locator("#close").boundingBox(), close);
  }
  await p.setViewportSize({ width: 1380, height: 950 });
  await p.fill("#save [name=note]", "Conferência teste 123");
  await p.click("#save button");
  assert.equal(await p.locator("#results tbody tr").count(), 4);
  await nav(2);
  await p.selectOption("[name=status]", "Conferido");
  await p.fill("[name=q]", "Conferência teste 123");
  await p.click("#results td button");
  await p.click("dialog summary");
  await p.fill("#save [name=note]", "Revisar dados");
  await p.click("#save button");
  assert.equal(await p.inputValue("[name=status]"), "Conferido");
  assert.equal(await p.locator("#results tbody tr").count(), 0);
  await nav(2);
  await p.selectOption("[name=status]", "Pendente");
  assert.equal(await p.locator("#results tbody tr").count(), 5);
  await p.click("#more");
  await p.selectOption("[name=issue]", "Com relato");
  assert.equal(await p.locator("#results tbody tr").count(), 4);
  await p.selectOption("[name=shift]", "Não informado");
  assert.equal(await p.locator("#results tbody tr").count(), 4);

  await nav(3);
  assert.equal(await p.locator("#new-task").count(), 0);
  await p.evaluate(() => {
    const key = "cicom:demo:v1";
    const data = JSON.parse(localStorage.getItem(key));
    data.tasks = [
      {
        id: "ADM-1",
        title: "Checar cadastro",
        owner: "Equipe",
        creator: "Equipe",
        prefix: "Sem vínculo",
        status: "Aberta",
        date: new Date().toISOString(),
        version: 0,
      },
    ];
    localStorage.setItem(key, JSON.stringify(data));
  });
  await p.reload();
  await p.waitForSelector("header sup");
  assert.equal(await p.textContent("header sup"), "6");
  await nav(5);
  assert.equal(await p.locator(".preferences details").count(), 3);
  assert.equal(
    await p.locator(".preferences details:last-child li").count(),
    1,
  );
  await p.uncheck("#alerts [value=check]");
  assert.equal(await p.textContent("header sup"), "1");
  assert.equal(await p.textContent('nav [data-go="3"] b'), "6");
  await p.reload();
  await p.click("#bell");
  assert.equal(await p.locator("#results tbody tr").count(), 1);
  assert(await p.isVisible("input[data-kind=task]"));
  await nav(5);
  await p.uncheck("#alerts [value=task]");
  assert.equal(await p.locator("#bell sup").count(), 0);
  await nav(0);
  await p.click("#bell");
  await p.check("#alerts [value=fault]");
  await p.click("#bell");
  assert.equal(
    await p.locator("#results tbody tr").count(),
    Number(await p.textContent("#bell sup")),
  );
  await nav(5);
  await p.uncheck("#alerts [value=fault]");
  await p.check("#alerts [value=task]");
  await p.check("#alerts [value=check]");
  await p.reload();
  await nav(3);
  await p.fill("#activity-search", "Checar");
  await p.click("input[data-kind=task]");
  assert.equal(await p.inputValue("#save [name=status]"), "Resolvida");
  await p.fill("#save [name=note]", "Cadastro verificado");
  await p.click("#save button");
  assert.equal(await p.textContent("header sup"), "5");
  assert(await p.isChecked("input[data-kind=task]"));
  await p.click("button[data-kind=task]");
  assert.match(await p.innerText("dialog"), /Cadastro verificado/);
  await p.click("#close");
  await p.fill("#activity-search", "");
  const flags = await p
    .locator(".activity input[type=checkbox]")
    .evaluateAll((els) => els.map((e) => e.checked));
  assert.deepEqual(flags, [...flags].sort());
  await p.selectOption(".activity select", "Elétrica");
  assert((await p.locator(".activity tbody tr").count()) > 0);
  await p.locator("input[data-kind=fault]").first().click();
  assert.equal(await p.inputValue("#save [name=status]"), "Liberada");
  await p.click("#close");
  assert.equal(
    await p.locator("input[data-kind=fault]").first().isChecked(),
    false,
  );
  await p.locator("button[data-kind=fault]").first().click();
  await p.fill("[name=note]", "teste");
  await p.selectOption("#save [name=status]", "Indisponível");
  await p.click("#save button");
  await nav(0);
  assert.equal(await p.textContent(".danger strong"), "3");
  assert.deepEqual(errors, []);
  await p.goto(url + "/gas");
  await p.waitForSelector("[role=alert]");
  assert.equal(await p.locator(".total").count(), 0);
});

test("contraste dos textos principais e de situação", () => {
  const css = readFileSync("apps/web/style.css", "utf8");
  const tokens = Object.fromEntries(
    Array.from(css.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6})/gi), (m) => [
      m[1],
      m[2],
    ]),
  );
  function luminance(color) {
    const channels = color
      .slice(1)
      .match(/../g)
      .map((hex) => parseInt(hex, 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  }
  for (const [fg, bg] of [
    ["text-secondary", "background"],
    ["text-primary", "background"],
    ["text-muted", "surface"],
    ["secondary", "tint"],
    ["surface", "secondary"],
    ["nav-muted", "secondary"],
    ["background", "secondary"],
    ["surface", "nav-active"],
    ["surface", "primary"],
    ["success-text", "success-soft"],
    ["info-text", "info-soft"],
    ["danger-text", "danger-soft"],
    ["surface", "danger-text"],
  ]) {
    const [light, dark] = [fg, bg]
      .map((name) => luminance(tokens[name] || name))
      .sort((a, b) => b - a);
    assert((light + 0.05) / (dark + 0.05) >= 4.5, fg + " / " + bg);
  }
});
