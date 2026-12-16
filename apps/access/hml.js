import { createServer } from "node:http";
import { randomBytes, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const base = "https://glgmgcmswpgjhochcnmc.supabase.co";
const digest = (s) => createHash("sha256").update(s).digest("hex");
const denied =
  "Acesso não confirmado. Confira seus dados ou procure a administração.";
export function staging(key, request = fetch) {
  if (!key?.startsWith("sb_publishable_"))
    throw Error("Configure a chave publicável de homologação");
  const sessions = new Map();
  let count = 0,
    until = 0;
  async function api(path, token, body, method) {
    const r = await request(base + path, {
      method: method ?? (body ? "POST" : "GET"),
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: {
        apikey: key,
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(body),
    });
    if (!r.ok) throw Error();
    return r.status === 204 ? null : r.json();
  }
  async function member(s) {
    if (!s.token || Date.now() >= s.end) throw Error();
    const rows = await api(
      "/rest/v1/cicom_memberships?select=user_id,unit,profile",
      s.token,
    );
    if (
      rows.length !== 1 ||
      rows[0].user_id !== s.uid ||
      rows[0].unit !== "24-CICOM"
    )
      throw Error();
    return rows[0].profile;
  }
  return createServer(async (req, res) => {
    const host = "localhost:" + req.socket.localPort;
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; font-src data:; img-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    );
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const reply = (status, data) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };
    if (req.headers.host !== host) return reply(403, {});
    const path = req.url;
    if (
      req.method === "GET" &&
      ["/", "/style.css", "/client.js"].includes(path)
    ) {
      const html = path === "/";
      res.setHeader(
        "Content-Type",
        html
          ? "text/html; charset=utf-8"
          : path.endsWith("js")
            ? "text/javascript; charset=utf-8"
            : "text/css",
      );
      const file = readFileSync(
        "dist/access/" + (html ? "index.html" : path.slice(1)),
        "utf8",
      );
      return res.end(
        html
          ? file
              .replace("<html ", '<html data-hml="true" ')
              .replace(
                "Teste local · Use apenas dados fictícios",
                "Homologação · Acesso restrito",
              )
          : file,
      );
    }
    if (
      req.method !== "POST" ||
      req.headers.origin !== "http://" + host ||
      req.headers["content-type"] !== "application/json"
    )
      return reply(403, {});
    const now = Date.now();
    for (const [id, s] of sessions) if (s.end <= now) sessions.delete(id);
    if (now >= until) {
      count = 0;
      until = now + 60000;
    }
    if (path !== "/logout" && ++count > 30)
      return reply(429, { error: "Aguarde um minuto." });
    const id = digest(
      req.headers.cookie?.match(
        /(?:^|; )__Host-cicom=([a-f0-9]{64})(?:;|$)/,
      )?.[1] || "",
    );
    const cookie = (value, ttl) =>
      res.setHeader(
        "Set-Cookie",
        "__Host-cicom=" +
          value +
          "; Secure; HttpOnly; Path=/; SameSite=Lax; Max-Age=" +
          ttl,
      );
    function issue(s, ttl, step, setup) {
      const value = randomBytes(32).toString("hex");
      sessions.set(digest(value), { ...s, end: Date.now() + ttl * 1000 });
      cookie(value, ttl);
      return reply(200, { step, setup });
    }
    try {
      let raw = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 2048) return reply(413, { error: denied });
      }
      const { email, password, code, token } = JSON.parse(raw);
      const s = sessions.get(id);
      if (path === "/logout") {
        sessions.delete(id);
        cookie("", 0);
        if (s?.token)
          await api("/auth/v1/logout?scope=local", s.token, {}).catch(() => {});
        return reply(200, { step: "login" });
      }
      if (path === "/login" || path === "/invite") {
        sessions.delete(id);
        const invite = path === "/invite";
        if (
          typeof password !== "string" ||
          password.length < 12 ||
          password.length > 128
        )
          throw Error();
        if (
          invite
            ? typeof token !== "string" ||
              !/^[A-Za-z0-9_-]{32,256}$/.test(token)
            : typeof email !== "string"
        )
          throw Error();
        const user = invite
          ? await api("/auth/v1/verify", null, {
              type: "invite",
              token_hash: token,
            })
          : await api("/auth/v1/token?grant_type=password", null, {
              email,
              password,
            });
        if (
          !user.user.email_confirmed_at ||
          !user.access_token ||
          !user.user.id
        )
          throw Error();
        let f = user.user.factors?.find(
          (f) => f.factor_type === "totp" && f.status === "verified",
        );
        let setup;
        if (invite) {
          if (!user.user.invited_at || f) throw Error();
          await api("/auth/v1/user", user.access_token, { password }, "PUT");
        }
        if (!f) {
          if (
            !user.user.invited_at ||
            user.user.factors?.some((f) => f.status === "verified")
          )
            throw Error();
          f = await api("/auth/v1/factors", user.access_token, {
            factor_type: "totp",
            issuer: "24 CICOM",
          });
          const { qr_code, secret } = f.totp;
          if (!secret || !qr_code) throw Error();
          setup = {
            secret,
            qr: qr_code.startsWith("data:image/svg+xml")
              ? qr_code
              : "data:image/svg+xml;charset=utf-8," +
                encodeURIComponent(qr_code),
          };
        }
        const route = "/auth/v1/factors/" + encodeURIComponent(f.id);
        const challenge = await api(
          route + "/challenge",
          user.access_token,
          {},
        );
        return issue(
          {
            route,
            challenge: challenge.id,
            token: user.access_token,
            uid: user.user.id,
            tries: 0,
          },
          120,
          "verify",
          setup,
        );
      }
      if (
        path === "/verify" &&
        s?.challenge &&
        ++s.tries <= 5 &&
        typeof code === "string" &&
        /^\d{6}$/.test(code)
      ) {
        const auth = await api(s.route + "/verify", s.token, {
          challenge_id: s.challenge,
          code,
        });
        if (sessions.get(id) !== s || s.end <= Date.now()) throw Error();
        sessions.delete(id);
        const ttl = Math.min(900, Math.floor(auth.expires_in));
        if (!(ttl > 0)) throw Error();
        const verified = {
          uid: s.uid,
          token: auth.access_token,
          end: Date.now() + ttl * 1000,
        };
        await member(verified);
        return issue(verified, ttl, "active");
      }
      if (path === "/session" && s && !s.challenge) {
        const profile = await member(s);
        if (sessions.get(id) === s)
          return reply(200, { step: "active", profile });
      }
      throw Error();
    } catch {
      if (path === "/session") sessions.delete(id);
      return reply(401, { error: denied });
    }
  });
}
if (import.meta.url === pathToFileURL(process.argv[1]).href)
  staging(process.env.CICOM_KEY).listen(3101, "127.0.0.1", () =>
    console.log("http://localhost:3101"),
  );
