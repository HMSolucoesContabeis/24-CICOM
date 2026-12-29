import { test } from "node:test";
import assert from "node:assert/strict";
import { project } from "../apps/sheets/panel.js";
import { chromium } from "playwright";
import { readFileSync, existsSync } from "node:fs";
test("Usuários separa gestão de papéis e análise de cadastros", async (t) => {
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ||
      (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  });
  t.after(() => browser.close());
  const p = await browser.newPage();
  p.setDefaultTimeout(5000);
  let owner = true;
  const members = [
    {
      id: "o",
      email: "o@example.org",
      role: "owner",
      date: new Date().toISOString(),
    },
    {
      id: "x",
      email: "x@example.org",
      role: "user",
      date: new Date().toISOString(),
    },
  ];
  let pending,
    decisions = [];
  await p.route("https://app.invalid/**", async (route) => {
    if (route.request().url().endsWith("/painel"))
      return route.fulfill({
        contentType: "text/html",
        body: readFileSync("dist/panel-sheets/index.html", "utf8"),
      });
    if (!route.request().url().endsWith("/fleet"))
      return route.fulfill({ json: {} });
    const cmd = route.request().postDataJSON().command;
    if (cmd) {
      decisions.push(cmd.decision);
      pending = pending.filter((r) => r.id !== cmd.id);
      if (cmd.decision === "promote") members[1].role = "admin";
      if (cmd.decision === "demote") members[1].role = "user";
      return route.fulfill({ json: { pending, members, owner } });
    }
    const snapshot = project({
      db: { checks: [], faults: [] },
      review: [],
      summary: { aptas: 0, total: 0, revisar: 0, relatos: 0 },
    });
    snapshot.data.accessRequests = pending;
    if (pending) Object.assign(snapshot.data, { members, owner });
    return route.fulfill({ json: snapshot });
  });
  await p.goto("https://app.invalid/painel");
  await p.click('nav [data-go="5"]');
  await p.waitForSelector(".settings");
  assert.equal(await p.locator(".access-review").count(), 0);
  assert.equal(await p.locator('nav [data-go="7"]').count(), 0);
  pending = ["a", "b"].map((id) => ({
    id,
    email: id + "@example.org",
    date: new Date().toISOString(),
  }));
  await p.reload();
  await p.click('nav [data-go="7"]');
  for (const decision of ["approve", "deny"]) {
    await p.click('[data-access="' + decision + '"]');
    assert.equal(decisions.length, 2 - pending.length);
    await p.click("[data-accept-access]");
    await p.waitForSelector("[data-accept-access]", { state: "hidden" });
  }
  assert.deepEqual(decisions, ["approve", "deny"]);
  await p.waitForSelector(".access-review .empty");
  for (const d of ["promote", "demote"]) {
    assert.equal(await p.locator(".role-action").count(), 1);
    await p.click('[data-access="' + d + '"]');
    await p.click("[data-accept-access]");
    await p.waitForSelector("[data-accept-access]", { state: "hidden" });
  }
  assert.deepEqual(decisions, ["approve", "deny", "promote", "demote"]);
  owner = false;
  await p.reload();
  await p.waitForSelector(".access-review");
  assert.equal(await p.locator(".role-action").count(), 0);
});
