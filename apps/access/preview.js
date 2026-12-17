import { readPrivateSheet } from "../sheets/vercel.js";
import { staging } from "./hml.js";
import { sharedStore } from "./store.js";
import { gunzipSync } from "node:zlib";
let handle;
export default async function preview(req, res) {
  const {
    VERCEL_ENV,
    VERCEL_URL,
    CICOM_KEY: key,
    CICOM_GATE: gate,
    CICOM_SEAL: seal,
  } = process.env;
  res.setHeader("Cache-Control", "private, no-store");
  if (
    VERCEL_ENV !== "preview" ||
    !VERCEL_URL ||
    req.headers.host !== VERCEL_URL
  )
    return res.writeHead(403).end();
  try {
    if (!handle) {
      const assets = JSON.parse(
        gunzipSync(Buffer.from(ASSETS, "base64")).toString(),
      );
      const server = staging(key, fetch, readPrivateSheet, gate, {
        host: VERCEL_URL,
        asset: (path) => assets[path],
        store: sharedStore({ key, gate, seal }),
      });
      handle = server.listeners("request")[0];
    }
    const url = new URL(req.url, "https://" + VERCEL_URL);
    req.url =
      url.pathname === "/api/preview"
        ? "/" + (url.searchParams.get("route") || "")
        : url.pathname;
    await handle(req, res);
  } catch {
    if (!res.headersSent) res.writeHead(503);
    res.end();
  }
}
