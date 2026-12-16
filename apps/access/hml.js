import { createServer } from "node:http";
import { randomBytes, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const base = "https://glgmgcmswpgjhochcnmc.supabase.co";
const digest = (s) => createHash("sha256").update(s).digest("hex");
const denied = "Acesso não confirmado. Confira seus dados ou recupere a senha.";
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
  function credentials(auth, uid) {
    if (
      !uid ||
      auth.user?.id !== uid ||
      !auth.user.email_confirmed_at ||
      !auth.access_token ||
      !auth.refresh_token ||
      !(auth.expires_in > 30)
    )
      throw Error();
    return {
      uid,
      token: auth.access_token,
      refresh: auth.refresh_token,
      renew: Date.now() + (auth.expires_in - 30) * 1000,
    };
  }
  async function member(s) {
    if (!s.token || Date.now() >= s.end) throw Error();
    if (Date.now() >= s.renew) {
      s.refreshing ??= api("/auth/v1/token?grant_type=refresh_token", null, {
        refresh_token: s.refresh,
      })
        .then((auth) => Object.assign(s, credentials(auth, s.uid)))
        .finally(() => {
          delete s.refreshing;
        });
      await s.refreshing;
    }
    const rows = await api(
      "/rest/v1/cicom_memberships?select=user_id,unit",
      s.token,
    );
    if (
      rows.length !== 1 ||
      rows[0].user_id !== s.uid ||
      rows[0].unit !== "24-CICOM"
    )
      throw Error();
  }
  return createServer(async (req, res) => {
    const host = "localhost:" + req.socket.localPort;
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; font-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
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
    for (const [id, s] of sessions)
      if (s.end <= now || s.idle <= now) sessions.delete(id);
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
    function issue(s, ttl, step) {
      const value = randomBytes(32).toString("hex");
      sessions.set(digest(value), { ...s, end: Date.now() + ttl * 1000 });
      cookie(value, ttl);
      return reply(200, { step });
    }
    try {
      let raw = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 2048) return reply(413, { error: denied });
      }
      const { email, password, token, interaction } = JSON.parse(raw);
      const s = sessions.get(id);
      if (path === "/logout") {
        sessions.delete(id);
        cookie("", 0);
        if (s?.token)
          await api("/auth/v1/logout?scope=local", s.token, {}).catch(() => {});
        return reply(200, { step: "login" });
      }
      if (
        path === "/recover" &&
        typeof email === "string" &&
        email.length <= 254
      ) {
        await api("/auth/v1/recover", null, { email }).catch(() => {});
        return reply(200, { step: "sent" });
      }
      if (
        path === "/reset" &&
        typeof token === "string" &&
        /^[a-zA-Z0-9_-]{32,256}$/.test(token) &&
        typeof password === "string" &&
        password.length >= 12 &&
        password.length <= 128
      ) {
        const auth = await api("/auth/v1/verify", null, {
          type: "recovery",
          token_hash: token,
        });
        if (!auth.user?.id || !auth.access_token) throw Error();
        await api("/auth/v1/user", auth.access_token, { password }, "PUT");
        for (const [k, v] of sessions)
          if (v.uid === auth.user.id) sessions.delete(k);
        await api("/auth/v1/logout?scope=global", auth.access_token, {});
        return reply(200, { step: "changed" });
      }
      if (
        path === "/login" &&
        typeof email === "string" &&
        typeof password === "string" &&
        password
      ) {
        sessions.delete(id);
        const auth = await api("/auth/v1/token?grant_type=password", null, {
          email,
          password,
        });
        const account = {
          ...credentials(auth, auth.user?.id),
          end: now + 43200000,
          idle: now + 900000,
        };
        try {
          await member(account);
        } catch {
          await api("/auth/v1/logout?scope=local", account.token, {}).catch(
            () => {},
          );
          throw Error();
        }
        return issue(account, 43200, "active");
      }
      if (path === "/session" && s) {
        await member(s);
        if (sessions.get(id) === s) {
          if (interaction === true) s.idle = now + 900000;
          return reply(200, { step: "active" });
        }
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
