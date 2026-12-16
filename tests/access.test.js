import { existsSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { localServer } from "../apps/access/server.js";
import { once } from "node:events";
test("Acesso fictício, recuperação e revogação", async (t) => {
  const fixture = {};
  const server = localServer((data) => Object.assign(fixture, data)).listen(
    0,
    "127.0.0.1",
  );
  t.after(() => server.close());
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  });
  t.after(() => browser.close());
  const page = await (await browser.newContext()).newPage();
  await page.setViewportSize({ width: 320, height: 640 });
  page.setDefaultTimeout(3000);
  await page.goto(origin);
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const login = async (password) => {
    await page.fill("#email", fixture.email);
    await page.fill("#password", password);
    await click("Entrar");
    await page.waitForSelector("#code");
  };
  await login(fixture.password);
  const old = fixture.code;
  const post = async (path, data, source = origin) =>
    page.request.post(origin + "/" + path, {
      headers: { Origin: source },
      data,
    });
  assert.equal(
    (
      await post("recover", { email: fixture.email }, "https://example.org")
    ).status(),
    403,
  );
  const unknown = await post("recover", { email: "unknown@example.invalid" });
  assert(!fixture.link);
  assert.deepEqual(
    await unknown.json(),
    await (await post("recover", { email: fixture.email })).json(),
  );
  const token = fixture.link.split("#")[1];
  const other = await page.context().newPage();
  await other.goto(fixture.link);
  await other.fill("#password", "ficticia-nova-123");
  assert.equal(other.url(), origin + "/");
  await other.click(".primary");
  await other.getByText("Senha atualizada").waitFor();
  assert.equal(
    (await post("reset", { token, password: fixture.password })).status(),
    400,
  );
  assert.equal((await post("verify", { code: old })).status(), 400);
  assert.equal(
    (
      await post("login", { email: fixture.email, password: fixture.password })
    ).status(),
    400,
  );
  await click("Voltar ao login");
  await login("ficticia-nova-123");
  await page.fill("#code", fixture.code);
  await click("Confirmar");
  await click("Sair");
  await page.waitForSelector("#email");
});
