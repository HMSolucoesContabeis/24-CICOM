import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { randomBytes, randomInt, createHash } from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const random = () => randomBytes(32).toString("hex");
const hash = (value) => createHash("sha256").update(value).digest("hex");
const files = {
  "/": "index.html",
  "/client.js": "client.js",
  "/style.css": "style.css",
};
export function localServer(report) {
  const email = "teste@example.invalid";
  const initial = random().slice(0, 16);
  let password = hash(initial),
    reset,
    challenge,
    attempts = 0,
    windowEnd = 0;
  report({ email, password: initial });
  return createServer(async (req, res) => {
    const host = "127.0.0.1:" + req.socket.localPort;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; font-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    );
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const route = req.url;
    if (req.headers.host !== host) {
      res.writeHead(403).end();
      return;
    }
    if (req.method === "GET" && Object.hasOwn(files, route)) {
      res.setHeader(
        "Content-Type",
        {
          "/": "text/html",
          "/client.js": "text/javascript",
          "/style.css": "text/css",
        }[route] + "; charset=utf-8",
      );
      return res.end(readFileSync("dist/access/" + files[route]));
    }
    function send(status, payload) {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(payload));
    }
    const next = (step) => send(200, { step });
    const fail = (error) => send(400, { error });
    if (
      req.method !== "POST" ||
      req.headers.origin !== "http://" + host ||
      req.headers["content-type"] !== "application/json"
    )
      return send(403, {});
    if (Date.now() > windowEnd) {
      attempts = 0;
      windowEnd = Date.now() + 60000;
    }
    if (++attempts > 30)
      return send(429, { error: "Aguarde um minuto para tentar novamente." });
    let data;
    try {
      let raw = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 2048) return send(413, {});
      }
      data = JSON.parse(raw);
      if (
        !data ||
        typeof data !== "object" ||
        Object.values(data).some((v) => typeof v !== "string")
      )
        throw Error();
    } catch {
      return fail("Dados inválidos.");
    }
    const known = data.email?.trim().toLowerCase() === email;
    switch (route) {
      case "/login": {
        if (!known || hash(data.password || "") !== password)
          return fail(
            "Não foi possível entrar. Confira seus dados ou recupere a senha.",
          );
        const id = random(),
          code = String(randomInt(100000, 1000000));
        challenge = {
          id: hash(id),
          code: hash(code),
          until: Date.now() + 120000,
          tries: 0,
        };
        report({ code });
        res.setHeader(
          "Set-Cookie",
          "test=" + id + "; HttpOnly; SameSite=Strict; Path=/; Max-Age=120",
        );
        return next("verify");
      }
      case "/verify": {
        const cookie = req.headers.cookie?.match(
          /(?:^|; )test=([a-f0-9]{64})(?:;|$)/,
        )?.[1];
        if (
          !challenge ||
          challenge.until <= Date.now() ||
          hash(cookie || "") !== challenge.id ||
          ++challenge.tries > 5 ||
          hash(data.code || "") !== challenge.code
        )
          return fail(
            "Código inválido ou expirado. Volte ao login para tentar novamente.",
          );
        challenge = null;
        res.setHeader(
          "Set-Cookie",
          "test=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
        );
        return next("active");
      }
      case "/recover":
        if (known) {
          const token = random();
          reset = { id: hash(token), until: Date.now() + 600000 };
          report({ link: "http://" + host + "/#" + token });
        }
        return next("sent");
      case "/reset":
        if (
          !reset ||
          reset.until <= Date.now() ||
          hash(data.token || "") !== reset.id
        )
          return fail("Link inválido ou expirado. Solicite outro.");
        if (
          !data.password ||
          data.password.length < 12 ||
          data.password.length > 128
        )
          return fail("Use de 12 a 128 caracteres.");
        password = hash(data.password);
        reset = challenge = null;
        return next("changed");
      case "/logout":
        challenge = null;
        return next("login");
      default:
        return send(404, {});
    }
  });
}
if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  localServer((values) =>
    console.log("Somente simulação local", values),
  ).listen(3100, "127.0.0.1", () => console.log("http://127.0.0.1:3100"));
}
