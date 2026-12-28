import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
const read = (p) => readFileSync(p, "utf8");
for (const target of ["demo", "gas", "sheets", "panel", "panel-sheets"]) {
  const demo = target === "demo";
  const dir = "dist/" + target;
  mkdirSync(dir, { recursive: true });
  const bundle = await build({
    entryPoints: ["apps/web/main.js"],
    external: ["html2canvas", "dompurify", "canvg"],
    bundle: true,
    write: false,
    minify: true,
    define: {
      PRIVATE: String(target.startsWith("panel")),
      DEMO: String(demo),
      SHEETS: String(target.endsWith("sheets")),
    },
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

mkdirSync("dist/access", { recursive: true });
writeFileSync(
  "dist/access/index.html",
  read("apps/access/index.html").replace("<!-- PMAM -->", () =>
    read("apps/access/pmam.svg"),
  ),
);
copyFileSync("apps/access/client.js", "dist/access/client.js");
await build({
  entryPoints: ["apps/access/style.css"],
  outfile: "dist/access/style.css",
  bundle: true,
  loader: { ".woff2": "dataurl" },
});
