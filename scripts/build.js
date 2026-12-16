import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
const read = (p) => readFileSync(p, "utf8");
for (const target of ["demo", "gas", "sheets"]) {
  const demo = target === "demo";
  const dir = "dist/" + target;
  mkdirSync(dir, { recursive: true });
  const bundle = await build({
    entryPoints: ["apps/web/main.js"],
    bundle: true,
    write: false,
    minify: true,
    define: { DEMO: String(demo), SHEETS: String(target === "sheets") },
    loader: { ".woff2": "dataurl" },
    outdir: dir,
  });
  const [js, css] = bundle.outputFiles;
  const html = read("apps/web/index.html")
    .replace("/*CSS*/", () => css.text)
    .replace("/*JS*/", () => js.text);
  writeFileSync(dir + (target === "gas" ? "/Index.html" : "/index.html"), html);
}
const core = await build({
  entryPoints: ["packages/core/index.js"],
  bundle: true,
  globalName: "Core",
  write: false,
});
writeFileSync(
  "dist/gas/Code.gs",
  core.outputFiles[0].text + "\n" + read("apps/gas/Code.gs"),
);
copyFileSync("apps/gas/appsscript.json", "dist/gas/appsscript.json");
