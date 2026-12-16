import test from "node:test";
import assert from "node:assert/strict";
import { fleetRequest } from "../apps/access/fleet.js";

test("Duas gravações simultâneas preservam apenas a primeira revisão aceita", async () => {
  let stored;
  const api = async (path, token, body, method) => {
    if (!method) return stored ? [structuredClone(stored)] : [];
    if (method === "POST") stored = { revision: 1, ...body };
    else {
      if (!path.endsWith("revision=eq." + stored.revision)) return [];
      stored = { revision: stored.revision + 1, ...body };
    }
    return [structuredClone(stored)];
  };
  const a = { name: "A", token: "a" },
    b = { name: "B", token: "b" };
  const initial = await fleetRequest(api, a);
  const update = (who, prefix) =>
    fleetRequest(
      api,
      who,
      { action: "vehicle", prefix, model: "Teste", notes: "" },
      initial.revision,
    );
  const results = await Promise.all([update(a, "TEST-A"), update(b, "TEST-B")]);
  assert.equal(results.filter((r) => r.status === 409).length, 1);
  const latest = await fleetRequest(api, b);
  assert.equal(latest.revision, 2);
  assert.equal(latest.data.vehicles.length, initial.data.vehicles.length + 1);
  assert.equal(
    latest.data.log[0].user,
    latest.data.vehicles[0].prefix.slice(-1),
  );
});
