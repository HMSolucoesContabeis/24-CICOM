import { services } from "../../packages/core/services.js";
import { candidates } from "./curation.js";
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { once } from "node:events";

export function project(
  { db, summary, review },
  { dailyOfficers = false } = {},
) {
  const officers = {};
  if (dailyOfficers)
    for (const c of db.checks) if (c.driver) officers[c.id] = c.driver;
  const checks = db.checks.map(
    ({ id, prefix, date, kmInitial, shift, issue, source }) => ({
      id,
      prefix,
      date,
      kmInitial:
        Number.isSafeInteger(kmInitial) && kmInitial >= 0 ? kmInitial : null,
      shift,
      issue,
      source,
      status: issue ? "Com relato" : "Sem relato",
      driver: "Restrito",
      original: {},
    }),
  );
  const byPrefix = new Map();
  for (const check of checks) {
    const { prefix, date, status } = check;
    if (!byPrefix.has(prefix)) {
      const model = /^(S10|SPIN)-[0-9]+$/.exec(prefix)?.[1];
      byPrefix.set(prefix, {
        id: prefix,
        prefix,
        model: model === "SPIN" ? "Spin" : model || "",
        date,
        status,
        checkCount: 0,
        reportCount: 0,
      });
    }
    const vehicle = byPrefix.get(prefix);
    vehicle.checkCount++;
    if (date > vehicle.date) Object.assign(vehicle, { date, status });
  }
  for (const fault of db.faults) {
    const vehicle = byPrefix.get(fault.prefix);
    if (vehicle) vehicle.reportCount++;
  }
  const vehicles = Array.from(byPrefix.values()).sort((a, b) =>
    a.prefix.localeCompare(b.prefix),
  );
  return {
    user: { role: "Consulta", name: "Consulta local" },
    data: {
      checks,
      ...(dailyOfficers ? { officers } : {}),
      vehicles,
      faults: db.faults,
      log: [],
      tasks: [],
      summary,
      review: review.map(({ line, reasons }) => ({ line, reasons })),
      curation: candidates(db.faults, review),
      updated: new Date().toISOString(),
    },
  };
}

export async function panel(read) {
  const html = readFileSync(
    new URL("../../dist/sheets/index.html", import.meta.url),
  );
  const token = randomBytes(32).toString("hex");
  let data = project(await read()),
    refresh;
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    );
    const stop = (code) => {
      res.writeHead(code);
      res.end();
    };
    if (req.headers.host !== host || req.method !== "GET") return stop(403);
    if (req.url === "/") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(html);
    }
    if (
      req.url !== "/snapshot" ||
      req.headers.authorization !== "Bearer " + token
    )
      return stop(403);
    try {
      if (Date.now() - Date.parse(data.data.updated) >= 300000) {
        refresh ??= read()
          .then((result) => {
            data = project(result);
          })
          .finally(() => {
            refresh = null;
          });
        await refresh;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    } catch {
      return stop(503);
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const host = "127.0.0.1:" + server.address().port;
  return { server, url: "http://" + host + "/#" + token };
}

export function reportRecords({ db }, { date, id, sent }) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
  const rows = services(db.checks, date);
  return rows
    .filter(
      ({ check }) => id === null || (check.id === id && check.date === sent),
    )
    .map(({ check, ...km }) => ({
      ...km,
      id: check.id,
      date: check.date,
      prefix: check.prefix,
      kmInitial: check.kmInitial,
      answers: Object.entries(check.original),
    }));
}
