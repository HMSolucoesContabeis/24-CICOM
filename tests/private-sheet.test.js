import test from "node:test";
import assert from "node:assert/strict";
import { privateReader } from "../apps/sheets/vercel.js";
test("Leitor privado usa identidade temporária, escopo de leitura e destino fixo", async () => {
  const env = {
    VERCEL_ENV: "preview",
    SHEETS_ACCOUNT: "test@example.iam.gserviceaccount.com",
    SHEETS_PROJECT_NUMBER: "123456789",
  };
  const calls = [];
  const client = await privateReader(
    env,
    async () => "oidc",
    async (url, opts) => {
      calls.push({ url, ...opts });
      return Response.json(
        [
          { access_token: "exchange" },
          { accessToken: "readonly" },
          { values: [] },
        ][calls.length - 1],
      );
    },
  );
  assert.deepEqual(JSON.parse(calls[1].body).scope, [
    "https://www.googleapis.com/auth/spreadsheets.readonly",
  ]);
  const url = "https://sheets.googleapis.com/v4/spreadsheets/test";
  await assert.rejects(client.request({ url, method: "POST" }));
  await assert.rejects(
    client.request({ url: "https://example.org", method: "GET" }),
  );
  await client.request({ url, method: "GET", params: {} });
  assert.equal(calls[2].headers.Authorization, "Bearer readonly");
  assert.equal(calls[2].redirect, "error");
  await assert.rejects(privateReader({ ...env, VERCEL_ENV: "production" }));
});
