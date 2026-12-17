import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const magic = Buffer.from("CICOM01");
export function seal(data, key) {
  if (!data.length) throw Error("Backup vazio");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(magic);
  const content = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([magic, iv, cipher.getAuthTag(), content]);
}
export function open(data, key) {
  if (data.length <= 35 || !data.subarray(0, 7).equals(magic))
    throw Error("Formato inválido");
  const cipher = createDecipheriv("aes-256-gcm", key, data.subarray(7, 19));
  cipher.setAAD(magic);
  cipher.setAuthTag(data.subarray(19, 35));
  return Buffer.concat([cipher.update(data.subarray(35)), cipher.final()]);
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [, , mode, path] = process.argv;
  if (!path || !["seal", "open"].includes(mode))
    throw Error("Informe seal ou open e o caminho do arquivo cifrado");
  const key = readFileSync(process.env.CICOM_BACKUP_KEY_FILE);
  if (key.length !== 32) throw Error("A chave deve ter 32 bytes");
  if (mode === "seal") {
    const out = seal(readFileSync(0), key);
    writeFileSync(path, out, { flag: "wx", mode: 0o600 });
  } else process.stdout.write(open(readFileSync(path), key));
}
