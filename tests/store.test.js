import test from "node:test";
import assert from "node:assert/strict";
import { sharedStore } from "../apps/access/store.js";
test("Sessões entre instâncias são cifradas, expiram e não ressuscitam após sair", async () => {
  let row;
  const cfg = {
    key: "test",
    gate: "test",
    seal: "a".repeat(64),
    request: async (url, opts) => {
      const body = opts.body && JSON.parse(opts.body);
      if (opts.method === "POST") row = body;
      if (opts.method === "PATCH" && row) Object.assign(row, body);
      if (opts.method === "DELETE") row = null;
      return Response.json(row ? [row] : []);
    },
  };
  const first = sharedStore(cfg),
    second = sharedStore(cfg);
  const id = "b".repeat(64),
    s = {
      uid: "user",
      token: "private-test-token",
      idle: Date.now() + 60000,
      end: Date.now() + 120000,
    };
  await first.set(id, s);
  assert(!JSON.stringify(row).includes(s.token));
  assert.deepEqual(await second.get(id), s);
  await assert.rejects(() => second.get("c".repeat(64)));
  await second.save(id, { ...s, idle: Date.now() - 100 });
  assert.equal(await first.get(id), undefined);
  await first.delete(id);
  await assert.rejects(() => second.save(id, s));
  assert.equal(await second.get(id), undefined);
});

test("A função da prévia rejeita o ambiente de produção antes de carregar o app", async () => {
  const { default: preview } = await import("../apps/access/preview.js");
  const previous = process.env.VERCEL_ENV;
  let status;
  try {
    process.env.VERCEL_ENV = "production";
    await preview(
      { headers: {} },
      {
        setHeader() {},
        writeHead(code) {
          status = code;
          return this;
        },
        end() {},
      },
    );
    assert.equal(status, 403);
  } finally {
    if (previous === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = previous;
  }
});
