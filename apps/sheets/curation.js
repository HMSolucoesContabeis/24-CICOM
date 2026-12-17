import { createHash } from "node:crypto";

const normalize = (value) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[.!]+$/, "")
    .trim();
const key = (parts) =>
  createHash("sha256").update(JSON.stringify(parts)).digest("hex");

export function candidates(faults, review) {
  const groups = new Map();
  for (const f of [...faults].sort((a, b) => b.date.localeCompare(a.date))) {
    const issue = normalize(f.issue);
    if (
      !issue ||
      /^(ok|normal|tudo ok|nada a relatar|sem (defeitos?|problemas?|alteracao|alteracoes|novidades?)|nenhum(a)? (defeito|alteracao|problema))$/.test(
        issue,
      )
    )
      continue;
    const id = key(["fault", f.prefix, normalize(f.category), issue]);
    if (!groups.has(id))
      groups.set(id, {
        id,
        prefix: f.prefix,
        category: f.category,
        description: f.issue,
        date: f.date,
        sources: [],
      });
    if (!groups.get(id).sources.some((s) => s.line === f.checkId))
      groups.get(id).sources.push({ date: f.date, line: f.checkId });
  }
  for (const [id, group] of groups)
    if (group.sources.length < 2) groups.delete(id);
    else group.kind = "repeat";
  for (const row of review) {
    const id = key(["review", row.fingerprint || row.line, row.reasons]);
    if (!groups.has(id))
      groups.set(id, {
        id,
        kind: "review",
        prefix: row.prefix || "Não identificada",
        category: "Resposta inconsistente",
        description: row.reasons.join(" · "),
        date: row.date || null,
        sources: [],
      });
    groups
      .get(id)
      .sources.push({ date: row.date || null, line: "L-" + row.line });
  }
  return Array.from(groups.values(), (item) => ({
    ...item,
    signature: key([item.id, item.sources.map((r) => r.date)]),
    status: "A avaliar",
  }));
}

export async function curate(data, command, store) {
  const items = data.curation;
  let change = null;
  if (command) {
    const item = items.find((i) => i.id === command.id);
    if (
      !item ||
      item.signature !== command.signature ||
      !Number.isSafeInteger(command.version) ||
      command.version < 0 ||
      !["Confirmada", "Descartada", "Resolvida", "A avaliar"].includes(
        command.decision,
      )
    )
      return false;
    change = {
      id: item.id,
      signature: item.signature,
      revision: command.version,
      decision: command.decision,
    };
  }
  const result = await store({
    keys_in: items.map((i) => i.id),
    change_in: change,
  });
  if (result.conflict) return false;
  if (!Array.isArray(result.events)) throw Error("Histórico indisponível");
  const byId = new Map(items.map((i) => [i.id, i]));
  for (const item of items) {
    item.history = [];
    item.version = 0;
  }
  for (const event of result.events) {
    const item = byId.get(event.id);
    if (!item) continue;
    if (!item.version) {
      item.version = event.revision;
      if (event.signature === item.signature) item.status = event.status;
      else item.updated = true;
    }
    item.history.push({
      date: event.date,
      user: event.user,
      status: event.status === "A avaliar" ? "Reaberta" : event.status,
      prefix: item.prefix,
    });
  }
  data.canCurate = true;
  return true;
}
