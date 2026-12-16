import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { staging } from "../apps/access/hml.js";
import { chromium } from "playwright";
import { existsSync } from "node:fs";
test("Acesso por senha, suspensão e recuperação sem segundo fator", async (t) => {
  let active = false,
    changed = false,
    sent = false;
  const server = staging("sb_publishable_mock", async (url, opts) => {
    const ok = (data) => Response.json(data);
    if (url.includes("/token?grant_type=password"))
      return ok({
        user: { id: "test", email_confirmed_at: "yes" },
        access_token: "verified",
        expires_in: 3600,
        refresh_token: "private",
      });
    if (url.endsWith("/recover")) {
      sent = true;
      return ok({});
    }
    if (url.endsWith("/verify") && JSON.parse(opts.body).type === "recovery")
      return ok({ user: { id: "test" }, access_token: "reset" });
    if (
      url.endsWith("/user") &&
      opts.method === "PUT" &&
      opts.headers.Authorization === "Bearer reset"
    ) {
      changed = true;
      return ok({});
    }
    if (url.includes("/logout")) return new Response(null, { status: 204 });
    if (
      url.includes("/rest/") &&
      opts.headers.Authorization === "Bearer verified"
    )
      return ok(active ? [{ user_id: "test", unit: "24-CICOM" }] : []);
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

  async function login() {
    await page.fill("#email", "teste@example.invalid");
    await page.fill("#password", "password-fake");
    await page.click(".primary");
  }
  await login();
  await page.getByText(/Acesso não confirmado/).waitFor();
  active = true;
  await login();
  await page.getByText("Acesso confirmado").waitFor();
  const [cookie] = await page.context().cookies();
  assert(cookie.secure && cookie.httpOnly && cookie.value !== "verified");
  await page.reload();
  await page.getByText("Acesso confirmado").waitFor();
  active = false;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.waitForSelector("#email");
  await page.click(".link");
  await page.fill("#email", "teste@example.invalid");
  await page.click(".primary");
  await page.getByText("Confira seu e-mail").waitFor();
  assert(sent);
  await page.goto(origin + "/#recovery=" + "a".repeat(48));
  await page.reload();
  await page.fill("#password", "password-new-123");
  assert.equal(page.url(), origin + "/");
  await page.click(".primary");
  await page.getByText("Senha atualizada").waitFor();
  assert(changed);
});
