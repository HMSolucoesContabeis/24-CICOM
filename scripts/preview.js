import { build } from "esbuild";
import { gzipSync } from "node:zlib";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
const production = process.argv[2] === "--production";
const ref = process.env.CICOM_PRODUCTION_REF;
if (
  production &&
  (!/^[a-z]{20}$/.test(ref || "") || ref === "glgmgcmswpgjhochcnmc")
)
  throw Error(
    "Informe a referência de um projeto Supabase exclusivo de produção",
  );
const dir = !production
  ? "dist/preview"
  : process.argv[3] === "--test"
    ? "dist/test-production"
    : "dist/production";
const define = {
  INSTITUTIONAL: JSON.stringify(production),
  DB_ORIGIN: JSON.stringify(
    production
      ? "https://" + ref + ".supabase.co"
      : "https://glgmgcmswpgjhochcnmc.supabase.co",
  ),
};
const files = [
  "panel-sheets/index.html",
  "access/index.html",
  "access/style.css",
  "access/client.js",
].map((path) => "dist/" + path);
const assets = Object.fromEntries(
  files.map((path) => [path, readFileSync(path, "utf8")]),
);
if (production)
  assets["dist/access/client.js"] = assets["dist/access/client.js"].replaceAll(
    "glgmgcmswpgjhochcnmc",
    ref,
  );
mkdirSync(dir + "/api", { recursive: true });
await build({
  entryPoints: ["apps/access/preview.js"],
  platform: "node",
  format: "esm",
  bundle: true,
  minify: true,
  outfile: dir + "/api/preview.js",
  define: {
    ...define,
    ASSETS: JSON.stringify(gzipSync(JSON.stringify(assets)).toString("base64")),
    LOCAL_ONLY: "false",
  },
  external: ["@vercel/oidc"],
});
await build({
  entryPoints: ["scripts/check-preview-sheet.js"],
  platform: "node",
  format: "esm",
  packages: "external",
  bundle: true,
  define,
  outfile: dir + "/check.mjs",
});
const write = (file, value) =>
  writeFileSync(dir + "/" + file, JSON.stringify(value));
write("package.json", {
  private: true,
  dependencies: { "@vercel/oidc": "6.0.3" },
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
