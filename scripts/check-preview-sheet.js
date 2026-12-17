import { privateReader } from "../apps/sheets/vercel.js";
import { readSource } from "../apps/sheets/source.js";

// Check the real identity, sheet selector and schema without fetching responses.
let stage = "IDENTITY";
try {
  const client = await privateReader(process.env);
  stage = "METADATA";
  await readSource(
    {
      async request(options) {
        if (options.url.includes("/values/")) {
          stage = "HEADER";
          options.url = options.url.replace(/!A%3ABU$/, "!A1%3ABU1");
          if (!options.url.endsWith("!A1%3ABU1")) throw Error();
        }
        const result = await client.request(options);
        stage = stage === "HEADER" ? "SCHEMA" : "TAB";
        return result;
      },
    },
    process.env.SHEETS_URL,
  );
  console.log("CICOM_HEADER_OK");
} catch (err) {
  console.error(
    "CICOM_CHECK_FAILED",
    stage,
    err.stage || "CHECK",
    err.status || "",
  );
  process.exitCode = 1;
}
