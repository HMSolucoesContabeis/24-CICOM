import { build } from "esbuild";
import { gzipSync } from "node:zlib";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
const files = [
  "panel-sheets/index.html",
  "access/index.html",
  "access/style.css",
  "access/client.js",
].map((path) => "dist/" + path);
const assets = Object.fromEntries(
  files.map((path) => [path, readFileSync(path, "utf8")]),
);
mkdirSync("dist/preview/api", { recursive: true });
await build({
  entryPoints: ["apps/access/preview.js"],
  platform: "node",
  format: "esm",
  bundle: true,
  minify: true,
  outfile: "dist/preview/api/preview.js",
  define: {
    ASSETS: JSON.stringify(gzipSync(JSON.stringify(assets)).toString("base64")),
    LOCAL_ONLY: "false",
  },
  external: ["google-auth-library", "@vercel/oidc"],
});
await build({
  entryPoints: ["scripts/check-preview-sheet.js"],
  platform: "node",
  format: "esm",
  packages: "external",
  bundle: true,
  outfile: "dist/preview/check.mjs",
});
const write = (file, value) =>
  writeFileSync("dist/preview/" + file, JSON.stringify(value));
write("package.json", {
  private: true,
  dependencies: { "@vercel/oidc": "6.0.3", "google-auth-library": "10.5.0" },
  type: "module",
  engines: { node: "24.x" },
});
write("vercel.json", {
  buildCommand:
    "node check.mjs && mkdir -p public && printf 'User-agent: *\nDisallow: /\n' > public/robots.txt",
  outputDirectory: "public",
  rewrites: [
    "",
    "painel",
    "login",
    "fleet",
    "client.js",
    "style.css",
    "session",
    "register",
    "recover",
    "reset",
    "logout",
  ].map((route) => ({
    source: "/" + route,
    destination: "/api/preview?route=" + route,
  })),
});
