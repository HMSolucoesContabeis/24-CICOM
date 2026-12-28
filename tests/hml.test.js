import { createHash } from "node:crypto";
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
  let signup;
  let challenge,
    redirect,
    verifiedType,
    used = false;
  let stored;
  const server = staging(
    "sb_publishable_mock",
    async (url, opts) => {
      const ok = (data) => Response.json(data);
      if (url.includes("/rest/v1/cicom_fleet_hml")) {
        if (opts.headers["x-cicom-gate"] !== "a".repeat(64)) throw Error();
        if (opts.method === "POST")
          stored = { payload: JSON.parse(opts.body).payload, revision: 1 };
        if (opts.method === "PATCH") {
          if (!url.endsWith("revision=eq." + stored.revision)) return ok([]);
          stored = {
            payload: JSON.parse(opts.body).payload,
            revision: stored.revision + 1,
          };
        }
        return ok(stored ? [stored] : []);
      }
      if (
        url.includes("/token?grant_type=password") &&
        JSON.parse(opts.body).password === "incorrect"
      )
        return new Response(null, { status: 400 });
      if (url.includes("/token?grant_type=password"))
        return ok({
          user: { id: "test", email_confirmed_at: "yes" },
          access_token: "verified",
          expires_in: 3600,
          refresh_token: "private",
        });
      if (new URL(url).pathname === "/auth/v1/signup") {
        signup = {
          destination: new URL(url).searchParams.get("redirect_to"),
          ...JSON.parse(opts.body),
        };
        return ok({ id: "synthetic" });
      }
      if (new URL(url).pathname === "/auth/v1/recover") {
        redirect = new URL(url).searchParams.get("redirect_to");
        const payload = JSON.parse(opts.body);
        if (payload.code_challenge_method !== "s256") throw Error();
        challenge = payload.code_challenge;
        sent = true;
        return ok({});
      }
      if (
        url.includes("/auth/v1/verify?type=recovery&token=pkce_") &&
        opts.redirect === "manual" &&
        !opts.body
      )
        return new Response(null, {
          status: 303,
          headers: {
            Location: "http://localhost:3000/?code=" + "a".repeat(36),
          },
        });
      if (url.endsWith("grant_type=pkce")) {
        const body = JSON.parse(opts.body);
        if (
          !challenge ||
          createHash("sha256")
            .update(body.code_verifier)
            .digest("base64url") !== challenge ||
          body.auth_code !== "a".repeat(36)
        )
          return new Response(null, { status: 400 });
        challenge = null;
        return ok({ user: { id: "test" }, access_token: "reset" });
      }
      if (url.endsWith("/verify")) {
        const data = JSON.parse(opts.body);
        verifiedType = data.type;
        if (!data.token_hash) {
          if (
            used ||
            data.email !== "teste@example.invalid" ||
            data.token !== "01234567" ||
            data.type !== "recovery"
          )
            return new Response(null, { status: 403 });
          used = true;
        }
        return ok({ user: { id: "test" }, access_token: "reset" });
      }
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
    },
    null,
    "a".repeat(64),
  ).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  });
  t.after(() => browser.close());
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  const origin = "http://localhost:" + server.address().port;
  await page.goto(origin + "/painel");
  await page.waitForSelector("#email");
  assert.equal(page.url(), origin + "/");
  const post = (body) =>
    page.request.post(origin + "/fleet", {
      headers: { Origin: origin },
      data: body,
    });
  assert.equal((await post({})).status(), 401);
  page.on("pageerror", (e) => assert.fail(e.message));

  await page.click(".register");
  await page.fill("#email", "teste@example.invalid");
  await page.fill("#password", "password-fake");
  await page.fill("#confirm", "wrong");
  await page.click(".primary");
  await page.getByText("As senhas não coincidem.").waitFor();
  assert.equal(signup, undefined);
  await page.fill("#confirm", "password-fake");
  await page.click(".primary");
  await page.getByText("Confira seu e-mail", { exact: true }).waitFor();
  assert.equal(signup.destination, origin + "/?signup=1");
  assert.equal(signup.code_challenge_method, "s256");
  assert.equal(signup.confirm, undefined);
  await page.goto(origin + "/?signup=1&code=synthetic");
  await page.getByText("Confirmação recebida").waitFor();
  assert.equal(page.url(), origin + "/");
  assert.equal((await post({})).status(), 401);
  await page.click(".primary");
  async function login() {
    await page.fill("#email", "teste@example.invalid");
    await page.fill("#password", "password-fake");
    await page.click(".primary");
  }
  await page.fill("#email", "teste@example.invalid");
  await page.fill("#password", "incorrect");
  await page.click(".primary");
  await page.getByText(/Confira o e-mail e a senha do aplicativo/).waitFor();
  await page.click(".link");
  assert.equal(await page.inputValue("#email"), "teste@example.invalid");
  await page.click(".link");
  await login();
  await page.getByText(/Conta sem acesso à frota/).waitFor();
  active = true;
  await page.click(".register");
  await page.fill("#email", "teste@example.invalid");
  await page.fill("#password", "password-fake");
  await page.fill("#confirm", "password-fake");
  await page.click(".primary");
  await page.getByText("Já confirmei, entrar").waitFor();
  const confirmed = await page.context().newPage();
  await confirmed.goto(origin + "/?signup=1&code=synthetic");
  await confirmed.waitForURL(origin + "/painel", { timeout: 4000 });
  await confirmed.close();
  await page.waitForSelector("#profile");
  const [cookie] = await page.context().cookies();
  assert(cookie.secure && cookie.httpOnly && cookie.value !== "verified");
  assert.equal(page.url(), origin + "/painel");
  const version = await page
    .locator("meta[name=session]")
    .getAttribute("content");
  assert.equal((await post({ version: "invalid" })).status(), 401);
  const updated = await post({
    revision: 1,
    version,
    command: {
      action: "vehicle",
      prefix: "HML-TEST",
      model: "Teste",
      notes: "",
    },
  });
  assert.equal(updated.status(), 200);
  assert.equal((await updated.json()).revision, 2);
  assert.equal(
    (
      await post({ version, revision: 1, command: { action: "vehicle" } })
    ).status(),
    409,
  );
  await page.reload();
  await page.waitForSelector("#profile");
  await page.click('nav [data-go="1"]');
  await page.locator("td").filter({ hasText: "HML-TEST" }).first().waitFor();
  await page.click("#profile");
  await page.click("#logout");
  await page.waitForSelector("#email");
  assert.equal((await post({ version })).status(), 401);
  await login();
  await page.waitForSelector("#profile");
  assert.equal((await post({ version })).status(), 401);
  active = false;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.waitForSelector("#email");
  await page.click(".link");
  await page.fill("#email", "teste@example.invalid");
  await page.click(".primary");
  await page.getByText("Confira seu e-mail").waitFor();
  assert(sent);
  assert.equal(redirect, origin + "/");
  await page.click("summary");
  await page.fill("#password", "outra-senha-123");
  await page.fill("#code", "000000");
  await page.click(".primary");
  await page.getByText(/Código inválido/).waitFor();
  assert(!changed);
  await page.fill("#code", "01234567");
  await page.click(".primary");
  await page.getByText("Senha atualizada").waitFor();
  assert.equal(page.url(), origin + "/");
  assert(used && changed);
  const replay = await page.request.post(origin + "/reset", {
    headers: { Origin: origin },
    data: {
      email: "teste@example.invalid",
      password: "outra-senha-123",
      code: "01234567",
    },
  });
  assert.equal(replay.status(), 400);
  changed = false;
  await page.goto(origin + "/#recovery=" + "a".repeat(48));
  await page.getByText("Criar nova senha").waitFor();
  await page.fill("#password", "password-new-123");
  assert.equal(page.url(), origin + "/");
  await page.click(".primary");
  await page.getByText("Senha atualizada").waitFor();
  assert(changed);
  assert.equal(verifiedType, "recovery");
  await page.goto(origin + "/#activate=" + "b".repeat(48));
  await page.getByText("Ativar acesso à frota").waitFor();
  assert.equal(page.url(), origin + "/");
  await page.fill("#password", "nova-senha-ficticia");
  await page.click(".primary");
  await page.getByText("Senha atualizada").waitFor();
  assert.equal(verifiedType, "signup");
  changed = false;
  const callback = origin + "/?code=" + "a".repeat(36);
  const other = await browser.newPage();
  await other.goto(callback);
  await other.fill("#password", "outra-senha-123");
  await other.click(".primary");
  await other.getByText(/mesmo navegador/).waitFor();
  assert(!changed);
  await other.close();
  await page.goto(callback);
  assert.equal(page.url(), origin + "/");
  await page.fill("#password", "outra-senha-123");
  await page.click(".primary");
  await page.getByText("Senha atualizada").waitFor();
  assert(changed);
  assert(!challenge);
  assert(
    !(await page.context().cookies()).find(
      (c) => c.name === "__Host-cicom-recovery",
    ),
  );
  await page.goto(origin + "/?definir-senha=1");
  await page.getByText("Definir senha", { exact: true }).waitFor();
  await page.fill("#email", "teste@example.invalid");
  await page.click(".primary");
  await page.click("summary");
  await page.fill("#password", "outra-senha-123");
  await page.fill(
    "#code",
    "https://glgmgcmswpgjhochcnmc.supabase.co/auth/v1/verify?token=pkce_" +
      "a".repeat(48) +
      "&type=recovery",
  );
  await page.click(".primary");
  await page.getByText("Senha atualizada").waitFor();
  assert(!challenge);
  await page.goto(origin + "/?error=access_denied#error=access_denied");
  await page.getByText(/Link inválido ou expirado/).waitFor();
  assert.equal(page.url(), origin + "/");
  assert.equal(await page.evaluate(() => localStorage.length), 0);
});

test("Consulta autenticada restringe campos, bloqueia escritas e falha sem dados alternativos", async (t) => {
  let temporaryFailure = false;
  let available = true,
    reads = 0;
  const server = staging(
    "sb_publishable_mock",
    async (url) => {
      if (url.includes("/token?"))
        return Response.json({
          user: { id: "test", email_confirmed_at: "yes" },
          access_token: "test",
          refresh_token: "refresh",
          expires_in: 3600,
        });
      if (temporaryFailure && url.includes("/rest/v1/cicom_memberships")) {
        temporaryFailure = false;
        return new Response(null, { status: 503 });
      }
      if (url.includes("/rest/v1/cicom_memberships"))
        return Response.json([{ user_id: "test", unit: "24-CICOM" }]);
      throw Error();
    },
    async () => {
      reads++;
      if (!available) throw Error();
      return {
        db: {
          checks: [
            {
              id: "1",
              date: new Date().toISOString(),
              prefix: "TEST-1",
              driver: "hidden",
              original: { secret: "hidden" },
              status: "Pendente",
            },
          ],
          faults: [],
        },
        review: [],
        summary: { aptas: 1, total: 1, revisar: 0, relatos: 0 },
      };
    },
  ).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(5000);
  const origin = "http://localhost:" + server.address().port;
  const post = (data) =>
    page.request.post(origin + "/fleet", { headers: { Origin: origin }, data });
  assert.equal((await post({ version: "x" })).status(), 401);
  assert.equal(reads, 0);
  await page.goto(origin);
  await page.fill("#email", "teste@example.invalid");
  await page.fill("#password", "password-test");
  await page.click(".primary");
  await page.getByText("Viaturas observadas").waitFor();
  assert.equal(await page.locator(".sheet-totals dd").count(), 4);
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  const version = await page
    .locator("meta[name=session]")
    .getAttribute("content");
  await page.click("#menu");
  await page.click('nav [data-go="2"]');
  await page.waitForSelector("#results");
  temporaryFailure = true;
  await page.reload();
  assert.equal(page.url(), origin + "/painel");
  await page.waitForSelector("#results");
  assert.equal(await page.innerText("h1"), "Checklists");
  temporaryFailure = true;
  assert.equal((await post({ version })).status(), 503);
  const snapshot = await (await post({ version })).json();
  assert.equal(snapshot.data.checks[0].driver, "Restrito");
  assert.deepEqual(snapshot.data.checks[0].original, {});
  assert.equal(
    (await post({ version, command: { action: "vehicle" } })).status(),
    403,
  );
  assert.equal(reads, 3);
  available = false;
  assert.equal((await post({ version })).status(), 503);
});

test("Limite distribuído não envia identificação em claro e bloqueia antes do Auth", async (t) => {
  const server = staging(
    "sb_publishable_test",
    async (url, options) => {
      assert(url.endsWith("/rpc/cicom_auth_limit"));
      assert.equal(options.headers["x-cicom-gate"], "a".repeat(64));
      const data = JSON.parse(options.body);
      assert.equal(data.operation, "/login");
      for (const k of ["origin_key", "account_key"])
        assert.match(data[k], /^[a-f0-9]{64}$/);
      assert.deepEqual(Object.keys(data).sort(), [
        "account_key",
        "operation",
        "origin_key",
      ]);
      return Response.json(false);
    },
    null,
    "a".repeat(64),
    { host: "localhost" },
  ).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const { request } = await import("node:http");
  const result = await new Promise((resolve, reject) => {
    const r = request(
      {
        hostname: "127.0.0.1",
        port: server.address().port,
        path: "/login",
        method: "POST",
        headers: {
          Host: "localhost",
          Origin: "https://localhost",
          "Content-Type": "application/json",
          "x-real-ip": "192.0.2.10",
        },
      },
      (res) => {
        res.resume();
        resolve(res);
      },
    );
    r.on("error", reject);
    r.end(
      JSON.stringify({ email: "teste@example.invalid", password: "test-only" }),
    );
  });
  assert.equal(result.statusCode, 429);
  assert.equal(result.headers["retry-after"], "300");
});
