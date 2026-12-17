import { createHash } from "node:crypto";

// SHA-1 is required by the range protocol, never used for credential storage.
export async function exposed(password, request = fetch) {
  const digest = createHash("sha1")
    .update(password, "utf8")
    .digest("hex")
    .toUpperCase();
  const response = await request(
    "https://api.pwnedpasswords.com/range/" + digest.slice(0, 5),
    {
      headers: { "Add-Padding": "true", "User-Agent": "PasswordSafety/1.0" },
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    },
  );
  if (!response.ok) throw Error("range unavailable");
  const rows = (await response.text()).trim().split(/\r?\n/);
  if (!rows.length || !rows.every((line) => /^[A-F0-9]{35}:\d+$/i.test(line)))
    throw Error("invalid range");
  return rows.some(
    (row) =>
      row.slice(0, 35).toUpperCase() === digest.slice(5) &&
      Number(row.slice(36)) > 0,
  );
}
