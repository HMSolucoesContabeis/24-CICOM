import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
export function sharedStore({ key, gate, seal, request = fetch }) {
  if (!/^[a-f0-9]{64}$/.test(seal)) throw Error("Chave de sessão indisponível");
  const secret = Buffer.from(seal, "hex");
  const call = async (method, query, body) => {
    const response = await request(
      (typeof DB_ORIGIN !== "undefined"
        ? DB_ORIGIN
        : "https://glgmgcmswpgjhochcnmc.supabase.co") +
        "/rest/v1/cicom_sessions_hml" +
        query,
      {
        method,
        redirect: "error",
        signal: AbortSignal.timeout(6000),
        headers: {
          apikey: key,
          "x-cicom-gate": gate,
          "Content-Type": "application/json",
          Prefer: "return=representation",
        },
        body: JSON.stringify(body),
      },
    );
    if (!response.ok) throw Error("Sessão indisponível");
    return response.json();
  };
  function encrypt(id, s) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", secret, iv);
    cipher.setAAD(Buffer.from(id));
    return Buffer.concat([
      iv,
      cipher.update(JSON.stringify(s)),
      cipher.final(),
      cipher.getAuthTag(),
    ]).toString("base64");
  }
  const where = (id) => "?id=eq." + id;
  const iso = (t) => new Date(t).toISOString();
  return {
    async get(id) {
      const [row] = await call("GET", where(id));
      if (!row) return;
      const buf = Buffer.from(row.sealed, "base64");
      const cipher = createDecipheriv(
        "aes-256-gcm",
        secret,
        buf.subarray(0, 12),
      );
      cipher.setAAD(Buffer.from(id));
      cipher.setAuthTag(buf.subarray(-16));
      const s = JSON.parse(
        Buffer.concat([
          cipher.update(buf.subarray(12, -16)),
          cipher.final(),
        ]).toString(),
      );
      if (s.idle <= Date.now() || s.end <= Date.now()) return;
      return s;
    },
    async set(id, s) {
      const rows = await call("POST", "", {
        id,
        subject: s.uid,
        sealed: encrypt(id, s),
        expires_at: iso(s.end),
        idle_at: iso(s.idle),
      });
      if (rows.length !== 1) throw Error();
    },
    async save(id, s) {
      const rows = await call("PATCH", where(id), {
        sealed: encrypt(id, s),
        idle_at: iso(s.idle),
      });
      if (!rows.length) throw Error();
    },
    delete: (id) => call("DELETE", where(id)),
    revoke: (uid) => call("DELETE", "?subject=eq." + encodeURIComponent(uid)),
  };
}
