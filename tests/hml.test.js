import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { staging } from "../apps/access/hml.js";
import { chromium } from "playwright";
import { existsSync } from "node:fs";
test("Homologação exige MFA e revê o vínculo do servidor", async (t) => {
  let active = false;
  const server = staging("sb_publishable_mock", async (url, opts) => {
    const ok = (data) => Response.json(data);
    if (url.includes("/token?"))
      return ok({
        access_token: "pending",
        user: {
          id: "test",
          email_confirmed_at: "yes",
          factors: [{ factor_type: "totp", status: "verified", id: "x" }],
        },
      });
    if (url.endsWith("/challenge")) return ok({ id: "c" });
    if (url.endsWith("/verify"))
      return ok({ access_token: "verified", expires_in: 3600 });
    if (
      url.includes("/rest/") &&
      opts.headers.Authorization === "Bearer verified"
    )
      return ok(
        active
          ? [{ user_id: "test", unit: "24-CICOM", profile: "consulta" }]
          : [],
      );
    throw Error();
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(4000);
  const origin = "http://localhost:" + server.address().port;
  await page.goto(origin);
  assert.equal(await page.locator(".link").count(), 0);
  async function login() {
    await page.fill("#email", "teste@example.invalid");
    await page.fill("#password", "password-fake");
    await page.click(".primary");
    await page.fill("#code", "123456");
    await page.click(".primary");
  }
  await login();
  await page.getByText(/Acesso não confirmado/).waitFor();
  await page.click(".link");
  active = true;
  await login();
  await page.getByText(/Perfil de consulta/).waitFor();
  const [cookie] = await page.context().cookies();
  assert(cookie.secure && cookie.httpOnly && cookie.value !== "verified");
  active = false;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.waitForSelector("#email");
});
