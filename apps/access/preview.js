import { exposed } from "./password-check.js";
import { readPrivateSheet } from "../sheets/vercel.js";
import { staging } from "./hml.js";
import { sharedStore } from "./store.js";
import { gunzipSync } from "node:zlib";
let handle;
export default async function preview(req, res) {
  const {
    VERCEL_ENV,
    VERCEL_URL: deployment,
    CICOM_KEY: key,
    CICOM_GATE: gate,
    CICOM_SEAL: seal,
  } = process.env;
  const production = typeof INSTITUTIONAL !== "undefined" && INSTITUTIONAL;
  const VERCEL_URL = production ? "24-cicom-producao.vercel.app" : deployment;
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Strict-Transport-Security", "max-age=31536000");
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  );
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (
    VERCEL_ENV !== (production ? "production" : "preview") ||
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
        inviteAccess: production,
        passwordCheck: exposed,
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
    const route = req.url.split("?")[0];
    const read = ["/", "/painel", "/style.css", "/client.js"].includes(route);
    if (
      !read &&
      ![
        "/login",
        "/logout",
        "/session",
        "/register",
        "/recover",
        "/reset",
        "/fleet",
      ].includes(route)
    )
      return res.writeHead(404).end();
    if (req.method !== (read ? "GET" : "POST"))
      return res.writeHead(405, { Allow: read ? "GET" : "POST" }).end();
    if (
      !read &&
      req.headers["sec-fetch-site"] &&
      req.headers["sec-fetch-site"] !== "same-origin"
    )
      return res.writeHead(403).end();
    await handle(req, res);
  } catch {
    if (!res.headersSent) res.writeHead(503);
    res.end();
  }
}
