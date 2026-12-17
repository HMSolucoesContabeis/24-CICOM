import { createHash } from "node:crypto";
import { checklist73, ingest } from "../../packages/core/index.js";

const scope = "https://www.googleapis.com/auth/spreadsheets.readonly";
export const schema = (header) =>
  createHash("sha256").update(JSON.stringify(header)).digest("hex");
const expected =
  "10f4a4a62c8197de0c936d768b9c83deb837153126b5bf4117f8f9cd8822e9b4";

export async function serviceClient(email) {
  const { GoogleAuth, Impersonated } = await import("google-auth-library");
  if (!/^[a-z][a-z0-9-]+@[a-z0-9-]+\.iam\.gserviceaccount\.com$/.test(email))
    throw Error("Conta de serviço inválida");
  const sourceClient = await new GoogleAuth({
    scopes: ["https://www.googleapis.com/auth/cloud-platform"],
  }).getClient();
  return new Impersonated({
    sourceClient,
    targetPrincipal: email,
    targetScopes: [scope],
    lifetime: 900,
  });
}

export function snapshot(rows, fingerprint = expected) {
  const [header, ...lines] = rows;
  if (!header || schema(header) !== fingerprint)
    throw Error("Cabeçalho incompatível");
  const db = { checks: [], faults: [], vehicles: [], tasks: [], log: [] },
    review = [],
    ids = new Set(),
    pending = [];
  for (const [i, cells] of lines.entries()) {
    if (cells.every((v) => v === "" || v == null)) continue;
    const line = i + 2;
    const parsed = checklist73(header, cells, line, []);
    const serial = cells[0];
    const validDate =
      Number.isFinite(serial) && serial >= 36526 && serial <= 109575;
    if (!validDate) parsed.reasons.push("Data de envio inválida");
    if (parsed.reasons.length) {
      review.push({
        line,
        reasons: parsed.reasons,
        fingerprint: schema([
          serial,
          parsed.prefix,
          parsed.reasons,
          parsed.issue,
        ]),
        prefix: parsed.reasons.includes("Revisar viatura")
          ? null
          : parsed.prefix,
        date: validDate
          ? new Date(
              Math.round((serial - 25569) * 86400000) + 4 * 3600000,
            ).toISOString()
          : null,
      });
      continue;
    }
    // Sheets serial dates are local wall time. Both accepted zones are UTC-4 for this survey.
    const date = new Date(
      Math.round((serial - 25569) * 86400000) + 4 * 3600000,
    ).toISOString();
    if (ids.has(date))
      throw Error("Carimbo de envio repetido. Revise a origem.");
    ids.add(date);
    pending.push({
      ...parsed,
      id: "L-" + line,
      date,
      source: "Google Forms · linha " + line,
    });
  }
  pending.sort((a, b) => a.date.localeCompare(b.date));
  for (const row of pending) ingest(db, row);
  return {
    db,
    review,
    summary: {
      total: review.length + pending.length,
      aptas: pending.length,
      revisar: review.length,
      viaturas: new Set(pending.map((x) => x.prefix)).size,
      comRelato: pending.filter((x) => x.issue).length,
      relatos: db.faults.length,
    },
  };
}

export async function readSource(client, link, fingerprint = expected) {
  const url = new URL(link);
  const id = url.pathname.match(/^\/spreadsheets\/d\/([\w-]+)\//)?.[1];
  const gid =
    url.searchParams.get("gid") ??
    new URLSearchParams(url.hash.slice(1)).get("gid");
  if (
    url.origin !== "https://docs.google.com" ||
    !id ||
    !gid ||
    !/^\d+$/.test(gid)
  )
    throw Error("Link da aba inválido");
  const base = "https://sheets.googleapis.com/v4/spreadsheets/" + id;
  const get = async (path, params) =>
    (
      await client.request({
        url: base + path,
        params,
        method: "GET",
        timeout: 30000,
      })
    ).data;
  const meta = await get("", {
    fields: "properties(timeZone),sheets(properties(sheetId,title))",
  });
  const sheet = meta.sheets.find((s) => s.properties.sheetId === Number(gid));
  if (
    !sheet ||
    !["America/Puerto_Rico", "America/Manaus"].includes(
      meta.properties.timeZone,
    )
  )
    throw Error("Aba ou fuso incompatível");
  const range = "'" + sheet.properties.title.replaceAll("'", "''") + "'!A:BU";
  const data = await get("/values/" + encodeURIComponent(range), {
    valueRenderOption: "UNFORMATTED_VALUE",
    dateTimeRenderOption: "SERIAL_NUMBER",
  });
  return snapshot(data.values ?? [], fingerprint);
}
