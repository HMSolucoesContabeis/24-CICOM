import { getVercelOidcToken } from "@vercel/oidc";
import { readSource } from "./source.js";

export async function privateReader(
  env,
  getToken = getVercelOidcToken,
  request = fetch,
) {
  const production = typeof INSTITUTIONAL !== "undefined" && INSTITUTIONAL;
  const {
    VERCEL_ENV,
    SHEETS_ACCOUNT: account,
    SHEETS_PROJECT_NUMBER: number,
  } = env;
  if (
    VERCEL_ENV !== (production ? "production" : "preview") ||
    !/^[0-9]{6,20}$/.test(number || "") ||
    !/^[a-z][a-z0-9-]+@[a-z0-9-]+\.iam\.gserviceaccount\.com$/.test(
      account || "",
    )
  )
    throw Error("Integração Google indisponível");
  const call = async (url, options) => {
    const r = await request(url, {
      ...options,
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok)
      throw Object.assign(Error("Consulta Google indisponível"), {
        stage: new URL(url).hostname,
        status: r.status,
      });
    return r.json();
  };
  const subjectToken = await getToken();
  if (!subjectToken) throw Error("Identidade indisponível");
  const { access_token } = await call("https://sts.googleapis.com/v1/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      audience:
        "//iam.googleapis.com/projects/" +
        number +
        (production
          ? "/locations/global/workloadIdentityPools/cicom-production/providers/cicom-production"
          : "/locations/global/workloadIdentityPools/cicom-vercel/providers/cicom-preview"),
      grantType: "urn:ietf:params:oauth:grant-type:token-exchange",
      requestedTokenType: "urn:ietf:params:oauth:token-type:access_token",
      scope: "https://www.googleapis.com/auth/cloud-platform",
      subjectTokenType: "urn:ietf:params:oauth:token-type:jwt",
      subjectToken,
    }),
  });
  if (!access_token) throw Error("Identidade inválida");
  const { accessToken } = await call(
    "https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/" +
      account +
      ":generateAccessToken",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + access_token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        scope: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
        lifetime: "900s",
      }),
    },
  );
  if (!accessToken) throw Error("Credencial indisponível");
  return {
    async request({ url, params, method }) {
      if (
        method !== "GET" ||
        !url.startsWith("https://sheets.googleapis.com/v4/spreadsheets/")
      )
        throw Error("Consulta inválida");
      return {
        data: await call(url + "?" + new URLSearchParams(params), {
          method,
          headers: { Authorization: "Bearer " + accessToken },
        }),
      };
    },
  };
}
export async function readPrivateSheet() {
  const client = await privateReader(process.env);
  return readSource(client, process.env.SHEETS_URL);
}
