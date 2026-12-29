import { curate } from "../sheets/curation.js";
import { fleetRequest } from "./fleet.js";
import { project, reportRecords } from "../sheets/panel.js";
import { readSource, serviceClient } from "../sheets/source.js";
import { createServer } from "node:http";
import { randomBytes, createHash, createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const base =
  typeof DB_ORIGIN !== "undefined"
    ? DB_ORIGIN
    : "https://glgmgcmswpgjhochcnmc.supabase.co";
const digest = (s) => createHash("sha256").update(s).digest("hex");
const denied = "Acesso não confirmado. Confira seus dados ou recupere a senha.";
export function staging(
  key,
  request = fetch,
  readSheet = null,
  gate = process.env.CICOM_GATE,
  runtime = {},
) {
  if (!key?.startsWith("sb_publishable_"))
    throw Error("Configure a chave publicável de homologação");
  const sessions = runtime.store ?? new Map();
  const asset = runtime.asset ?? readFileSync;
  if (!readSheet && !/^[a-f0-9]{64}$/.test(gate))
    throw Error("Configure CICOM_GATE no servidor");
  const panel = asset(
    "dist/" + (readSheet ? "panel-sheets" : "panel") + "/index.html",
    "utf8",
  );

  let count = 0,
    until = 0;
  async function api(path, token, body, method) {
    const r = await request(base + path, {
      method: method ?? (body ? "POST" : "GET"),
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: {
        apikey: key,
        ...(path.startsWith("/rest/v1/cicom_fleet_hml") ||
        path === "/rest/v1/rpc/cicom_sheet_session" ||
        path === "/rest/v1/rpc/cicom_curation" ||
        path === "/rest/v1/rpc/cicom_authorized_session" ||
        path === "/rest/v1/rpc/cicom_access_review" ||
        path === "/rest/v1/rpc/cicom_auth_limit"
          ? { "x-cicom-gate": gate, Prefer: "return=representation" }
          : {}),
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(body),
    });
    if (!r.ok) throw Object.assign(Error(), { status: r.status });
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
  function invalidSession(error) {
    return error.noAccess || [400, 401, 403].includes(error.status);
  }
  async function member(s, id) {
    if (!s.token || Date.now() >= s.end || Date.now() >= s.idle)
      throw Object.assign(Error(), { noAccess: true });
    if (Date.now() >= s.renew) {
      s.refreshing ??= api("/auth/v1/token?grant_type=refresh_token", null, {
        refresh_token: s.refresh,
      })
        .then((auth) => Object.assign(s, credentials(auth, s.uid)))
        .finally(() => {
          delete s.refreshing;
        });
      await s.refreshing;
      if (runtime.store && id) await sessions.save(id, s);
    }
    if (readSheet && runtime.host) {
      const allowed = await api(
        runtime.emailAccess
          ? "/rest/v1/rpc/cicom_authorized_session"
          : "/rest/v1/rpc/cicom_sheet_session",
        s.token,
        {},
      );
      if (allowed !== true) throw Object.assign(Error(), { noAccess: true });
      return;
    }
    const rows = await api(
      "/rest/v1/cicom_memberships?select=user_id,unit",
      s.token,
    );
    if (rows.length === 0) throw Object.assign(Error(), { noAccess: true });
    if (
      rows.length !== 1 ||
      rows[0].user_id !== s.uid ||
      rows[0].unit !== "24-CICOM"
    )
      throw Error();
  }
  return createServer(async (req, res) => {
    const host = runtime.host ?? "localhost:" + req.socket.localPort;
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
    const path = req.url.split("?")[0];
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
      const file = asset(
        "dist/access/" + (html ? "index.html" : path.slice(1)),
        "utf8",
      );
      return res.end(
        html
          ? file
              .replace("<html ", '<html data-hml="true" ')
              .replace(
                "Teste local · Use apenas dados fictícios",
                runtime.emailAccess
                  ? "Acesso restrito à equipe autorizada"
                  : "Homologação · Acesso restrito",
              )
          : file,
      );
    }
    const id = digest(
      req.headers.cookie?.match(
        /(?:^|; )__Host-cicom=([a-f0-9]{64})(?:;|$)/,
      )?.[1] || "",
    );
    if (path === "/painel" && req.method === "GET") {
      if (id === digest("")) return res.writeHead(303, { Location: "/" }).end();
      // A failed network read is not proof of expiry. Never serve the panel before validation.
      let s;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          s = await sessions.get(id);
          if (!s) return res.writeHead(303, { Location: "/" }).end();
          await member(s, id);
          if (!runtime.store && sessions.get(id) !== s)
            return res.writeHead(303, { Location: "/" }).end();
          break;
        } catch (error) {
          if (invalidSession(error)) {
            await sessions.delete(id);
            return res.writeHead(303, { Location: "/" }).end();
          }
          if (attempt === 1) {
            res.writeHead(503, {
              "Content-Type": "text/html; charset=utf-8",
              "Retry-After": "3",
            });
            return res.end(
              '<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width"><title>24ª CICOM</title><p>Não foi possível verificar a sessão agora.</p><a href="/painel">Tentar novamente</a></html>',
            );
          }
          await new Promise((resolve) => setTimeout(resolve, 250));
        }
      }
      const nonce = randomBytes(20).toString("base64");
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader(
        "Content-Security-Policy",
        `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'self'; frame-src blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
      );
      return res.end(
        panel
          .replace(
            "<head>",
            `<head><meta name="session" content="${s.version}">`,
          )
          .replace("<script>", `<script nonce="${nonce}">`),
      );
    }
    if (
      req.method !== "POST" ||
      req.headers.origin !== (runtime.host ? "https://" : "http://") + host ||
      req.headers["content-type"] !== "application/json"
    )
      return reply(403, {});
    const now = Date.now();
    if (!runtime.store)
      for (const [id, s] of sessions)
        if (s.end <= now || s.idle <= now) await sessions.delete(id);
    if (now >= until) {
      count = 0;
      until = now + 60000;
    }
    const isAuth = ["/register", "/recover", "/reset", "/login"].includes(path);
    if (!runtime.host && isAuth && ++count > 30)
      return reply(429, { error: "Aguarde um minuto." });
    const cookie = (value, ttl) =>
      res.setHeader(
        "Set-Cookie",
        "__Host-cicom=" +
          value +
          "; Secure; HttpOnly; Path=/; SameSite=Lax; Max-Age=" +
          ttl,
      );
    async function issue(s, ttl, step) {
      const value = randomBytes(32).toString("hex");
      await sessions.set(digest(value), { ...s, end: Date.now() + ttl * 1000 });
      cookie(value, ttl);
      return reply(200, { step });
    }
    try {
      let raw =
        runtime.host && req.body
          ? typeof req.body === "string"
            ? req.body
            : JSON.stringify(req.body)
          : "";
      if (!raw) {
        req.setEncoding("utf8");
        for await (const chunk of req) {
          raw += chunk;
          if (raw.length > (path === "/fleet" ? 8192 : 2048))
            return reply(413, { error: denied });
        }
      }
      if (raw.length > (path === "/fleet" ? 8192 : 2048))
        return reply(413, { error: denied });
      const {
        email,
        password,
        token,
        activation,
        authCode,
        recoveryProof,
        code,
        interaction,
        version,
        command,
        revision,
      } = JSON.parse(raw);
      if (runtime.host && isAuth) {
        // Vercel supplies x-real-ip. Do not trust client-supplied forwarding chains.
        const ip = String(
          req.headers["x-real-ip"] || req.socket.remoteAddress || "unknown",
        );
        const subject =
          typeof email === "string" && email.trim()
            ? email.trim().toLowerCase()
            : ip;
        const hash = (value) =>
          createHmac("sha256", gate).update(value).digest("hex");
        let allowed;
        try {
          allowed = await api("/rest/v1/rpc/cicom_auth_limit", null, {
            origin_key: hash("origin:" + ip),
            account_key: hash(path + ":" + subject),
            operation: path,
          });
        } catch {
          return reply(503, {
            error:
              "Serviço de acesso indisponível. Tente novamente em instantes.",
          });
        }
        if (allowed !== true) {
          res.setHeader("Retry-After", "300");
          return reply(429, {
            error:
              "Muitas tentativas. Aguarde cinco minutos e tente novamente.",
          });
        }
      }
      const s = id === digest("") ? undefined : await sessions.get(id);
      if (
        (version !== undefined || path === "/fleet") &&
        (!s || !version || s.version !== version)
      )
        return reply(401, { error: denied });
      if (path === "/logout") {
        if (s) await sessions.delete(id);
        cookie("", 0);
        if (s?.token)
          await api("/auth/v1/logout?scope=local", s.token, {}).catch(() => {});
        return reply(200, { step: "login" });
      }
      if (
        runtime.passwordCheck &&
        (path === "/register" || path === "/reset") &&
        typeof password === "string" &&
        password.length >= 12 &&
        Buffer.byteLength(password) <= 72
      ) {
        try {
          if (await runtime.passwordCheck(password))
            return reply(400, {
              error:
                "Esta senha apareceu em vazamentos. Escolha outra senha exclusiva.",
            });
        } catch {
          return reply(503, {
            error:
              "Não foi possível verificar a segurança da senha. Tente novamente em instantes.",
          });
        }
      }
      if (path === "/register") {
        if (
          typeof email !== "string" ||
          email.length > 254 ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
          typeof password !== "string" ||
          password.length < 12 ||
          Buffer.byteLength(password) > 72
        )
          return reply(400, {
            error:
              "Confira o e-mail e use uma senha de pelo menos 12 caracteres.",
          });
        const destination =
          (runtime.host ? "https://" : "http://") + host + "/?signup=1";
        try {
          // Confirmation only. Discard the PKCE verifier so signup cannot create an app session.
          await api(
            "/auth/v1/signup?redirect_to=" + encodeURIComponent(destination),
            null,
            {
              email: email.trim(),
              password,
              code_challenge: createHash("sha256")
                .update(randomBytes(48).toString("base64url"))
                .digest("base64url"),
              code_challenge_method: "s256",
            },
          );
        } catch (error) {
          if (error.status === 429)
            return reply(429, { error: "Aguarde antes de tentar novamente." });
          return reply(400, {
            error:
              "Não foi possível concluir o cadastro. Confira os dados ou tente novamente mais tarde.",
          });
        }
        return reply(200, { step: "registered" });
      }
      if (
        path === "/recover" &&
        typeof email === "string" &&
        email.length <= 254
      ) {
        try {
          const verifier = randomBytes(48).toString("base64url");
          const destination =
            (runtime.host ? "https://" : "http://") + host + "/";
          await api(
            "/auth/v1/recover?redirect_to=" + encodeURIComponent(destination),
            null,
            {
              email: email.trim(),
              code_challenge: createHash("sha256")
                .update(verifier)
                .digest("base64url"),
              code_challenge_method: "s256",
            },
          );
          res.setHeader(
            "Set-Cookie",
            "__Host-cicom-recovery=" +
              verifier +
              "; Secure; HttpOnly; Path=/; SameSite=Lax; Max-Age=3600",
          );
        } catch (error) {
          if (error.status === 429)
            return reply(429, {
              error: "Aguarde um minuto antes de pedir outro código.",
            });
          if (!error.status || error.status >= 500)
            return reply(503, {
              error:
                "Não foi possível solicitar o código. Tente novamente em instantes.",
            });
        }
        return reply(200, { step: "sent" });
      }
      if (path === "/reset") {
        if (
          typeof password !== "string" ||
          password.length < 12 ||
          Buffer.byteLength(password) > 72
        )
          return reply(400, {
            error: "Use pelo menos 12 caracteres e no máximo 72 bytes.",
          });
        const otp =
          typeof code === "string" &&
          /^[0-9]{6,10}$/.test(code) &&
          typeof email === "string" &&
          email.length <= 254 &&
          email.includes("@") &&
          !activation &&
          !token;
        const link =
          code === undefined &&
          typeof token === "string" &&
          /^[a-zA-Z0-9_-]{32,256}$/.test(token);
        const pasted =
          typeof recoveryProof === "string" &&
          /^pkce_[a-zA-Z0-9_-]{32,200}$/.test(recoveryProof) &&
          !authCode &&
          !token &&
          !activation &&
          code === undefined;
        const pkce =
          pasted ||
          (typeof authCode === "string" &&
            /^[a-zA-Z0-9_-]{20,256}$/.test(authCode) &&
            !token &&
            !activation &&
            code === undefined);
        const verifier = req.headers.cookie?.match(
          /(?:^|; )__Host-cicom-recovery=([a-zA-Z0-9_-]{64})(?:;|$)/,
        )?.[1];
        if (pkce && !verifier)
          return reply(400, {
            error:
              "Abra o link no mesmo navegador em que solicitou a recuperação ou faça um novo pedido.",
          });
        if (!otp && !link && !pkce)
          return reply(400, { error: "Confira o código ou solicite outro." });
        let auth;
        try {
          let exchangeCode = authCode;
          if (pasted) {
            // Only contact our own Auth endpoint. Never follow the redirect.
            const check = await request(
              base +
                "/auth/v1/verify?type=recovery&token=" +
                encodeURIComponent(recoveryProof),
              {
                headers: { apikey: key },
                redirect: "manual",
                signal: AbortSignal.timeout(8000),
              },
            );
            const location = check.headers.get("location");
            exchangeCode =
              location && new URL(location).searchParams.get("code");
            if (!exchangeCode || !/^[a-zA-Z0-9_-]{20,256}$/.test(exchangeCode))
              return reply(400, {
                error: "Link inválido ou expirado. Solicite outro.",
              });
          }
          auth = pkce
            ? await api("/auth/v1/token?grant_type=pkce", null, {
                auth_code: exchangeCode,
                code_verifier: verifier,
              })
            : await api(
                "/auth/v1/verify",
                null,
                otp
                  ? { type: "recovery", email: email.trim(), token: code }
                  : {
                      type: activation === true ? "signup" : "recovery",
                      token_hash: token,
                    },
              );
        } catch (error) {
          if (error.status === 429)
            return reply(429, { error: "Aguarde antes de tentar novamente." });
          if (!error.status || error.status >= 500)
            return reply(503, {
              error: "Serviço temporariamente indisponível.",
            });
          return reply(400, {
            error: otp
              ? "Código inválido ou expirado. Confira o código mais recente ou solicite outro."
              : "Link inválido ou expirado.",
          });
        }
        if (!auth.user?.id || !auth.access_token) throw Error();
        if (pkce)
          res.setHeader(
            "Set-Cookie",
            "__Host-cicom-recovery=; Secure; HttpOnly; Path=/; SameSite=Lax; Max-Age=0",
          );
        try {
          await api("/auth/v1/user", auth.access_token, { password }, "PUT");
        } catch {
          await api("/auth/v1/logout?scope=local", auth.access_token, {}).catch(
            () => {},
          );
          return reply(400, {
            error:
              "Não foi possível atualizar a senha. Solicite outro link e escolha uma senha diferente.",
          });
        }
        if (runtime.store) await sessions.revoke(auth.user.id);
        else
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
        if (s) await sessions.delete(id);
        let auth;
        try {
          auth = await api("/auth/v1/token?grant_type=password", null, {
            email: email.trim(),
            password,
          });
        } catch (e) {
          if (e.status === 400)
            return reply(401, {
              error:
                "Confira o e-mail e a senha do aplicativo. Se já tinha conta, criar outra não altera sua senha. Use “Esqueci minha senha”.",
            });
          if (e.status === 429)
            return reply(429, {
              error: "Muitas tentativas. Aguarde antes de entrar novamente.",
            });
          return reply(503, {
            error:
              "Não foi possível validar o acesso agora. Tente novamente em instantes.",
          });
        }
        const account = {
          ...credentials(auth, auth.user?.id),
          version: randomBytes(16).toString("hex"),
          name: auth.user.email || auth.user.id,
          end: now + 43200000,
          idle: now + 900000,
        };
        try {
          await member(account);
        } catch (e) {
          await api("/auth/v1/logout?scope=local", account.token, {}).catch(
            () => {},
          );
          if (e.noAccess)
            return reply(403, {
              error: runtime.emailAccess
                ? "Acesso ainda não autorizado. A P4 analisa os cadastros confirmados. Após a liberação, entre novamente."
                : readSheet
                  ? "Sessão inválida ou acesso suspenso."
                  : "Conta sem acesso à frota. Solicite a liberação ao P4.",
            });
          return reply(503, {
            error: "Não foi possível verificar a autorização. Tente novamente.",
          });
        }
        return issue(account, 43200, "active");
      }
      if (path === "/fleet" && s) {
        await member(s, id);
        if (!runtime.store && sessions.get(id) !== s) throw Error();
        if (readSheet) {
          if (
            command?.action === "report" &&
            runtime.host &&
            runtime.emailAccess
          ) {
            const records = reportRecords(await readSheet(), command);
            await member(s, id);
            if (!records.length)
              return reply(409, {
                error: "Atualize o painel e tente novamente.",
              });
            return reply(200, { records });
          }
          const reviewAccess = (change_in) =>
            api("/rest/v1/rpc/cicom_access_review", s.token, { change_in });
          if (
            runtime.host &&
            runtime.emailAccess &&
            command?.action === "access"
          ) {
            const { id: target, email, decision } = command;
            if (
              typeof target !== "string" ||
              typeof email !== "string" ||
              !["approve", "deny", "promote", "demote"].includes(decision)
            )
              return reply(400, { error: denied });
            const result = await reviewAccess({ id: target, email, decision });
            if (!result) return reply(403, { error: denied });
            if (result.conflict)
              return reply(409, {
                error: "Solicitação já processada ou alterada.",
              });
            return reply(200, result);
          }
          if (command && (!runtime.host || command.action !== "curate"))
            return reply(403, { error: denied });
          let snapshot;
          try {
            snapshot = project(await readSheet(), {
              dailyOfficers: runtime.emailAccess === true,
            });
          } catch {
            return reply(503, { error: "Planilha indisponível" });
          }
          await member(s, id);
          if (!runtime.store && sessions.get(id) !== s) throw Error();
          if (runtime.host) {
            try {
              const ok = await curate(snapshot.data, command, (body) =>
                api("/rest/v1/rpc/cicom_curation", s.token, body),
              );
              if (!ok)
                return reply(409, {
                  error: "Atualize a fila antes de decidir.",
                });
            } catch {
              if (command)
                return reply(503, { error: "Curadoria indisponível" });
              snapshot.data.curation = null;
            }
          }
          if (runtime.host && runtime.emailAccess) {
            const access = await reviewAccess(null).catch(() => null);
            if (Array.isArray(access?.pending)) {
              snapshot.data.accessRequests = access.pending;
              snapshot.data.members = access.members;
              snapshot.data.owner = access.owner === true;
            }
          }
          snapshot.user.name = s.name;
          return reply(200, snapshot);
        }
        let result;
        try {
          result = await fleetRequest(api, s, command, revision);
        } catch (error) {
          if ([401, 403].includes(error.status)) throw error;
          return reply(503, { error: "Frota indisponível" });
        }
        if (!runtime.store && sessions.get(id) !== s) throw Error();
        if (result.status) return reply(result.status, { error: result.error });
        if (command) {
          s.idle = Date.now() + 900000;
          await sessions.save?.(id, s);
        }
        return reply(200, result);
      }
      if (path === "/session" && s) {
        await member(s, id);
        if (runtime.store || sessions.get(id) === s) {
          if (interaction === true) {
            s.idle = now + 900000;
            await sessions.save?.(id, s);
          }
          return reply(200, { step: "active" });
        }
      }
      return reply(401, { error: denied });
    } catch (error) {
      if (id !== digest("") && (path === "/session" || path === "/fleet")) {
        if (!invalidSession(error))
          return reply(503, {
            error: "Não foi possível verificar a sessão. Tente novamente.",
          });
        await sessions.delete(id);
      }
      return reply(401, { error: denied });
    }
  });
}
if (
  typeof LOCAL_ONLY === "undefined" &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { CICOM_KEY, SHEETS_ACCOUNT, SHEETS_URL } = process.env;
  let read = null;
  if (process.argv.includes("--sheets")) {
    if (!SHEETS_URL || !SHEETS_ACCOUNT)
      throw Error("Configure a planilha e a conta de leitura");
    const client = await serviceClient(SHEETS_ACCOUNT);
    read = () => readSource(client, SHEETS_URL);
  }
  staging(CICOM_KEY, fetch, read).listen(3101, "127.0.0.1", () =>
    console.log("http://localhost:3101"),
  );
}
