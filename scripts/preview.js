import { build } from "esbuild";
import { gzipSync } from "node:zlib";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
const files = [
  "panel/index.html",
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
  plugins: [
    {
      name: "no-sheets",
      setup(b) {
        b.onResolve({ filter: /sheets\/(source|panel)\.js$/ }, () => ({
          path: "disabled",
          namespace: "no-sheets",
        }));
        b.onLoad({ filter: /.*/, namespace: "no-sheets" }, () => ({
          contents:
            "export const project=()=>{throw Error()},readSource=project,serviceClient=project",
        }));
      },
    },
  ],
});
const write = (file, value) =>
  writeFileSync("dist/preview/" + file, JSON.stringify(value));
write("package.json", {
  private: true,
  type: "module",
  engines: { node: "24.x" },
});
write("vercel.json", {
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
