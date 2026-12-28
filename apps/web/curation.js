import { gridIssue } from "./components.js";
import {
  esc,
  stamp,
  icon,
  table,
  details,
  timeline,
  badge,
  listTools,
} from "./components.js";
const closed = (r) => ["Resolvida", "Descartada"].includes(r.status);
export const pendingCount = (db) =>
  db.curation?.filter((r) => !closed(r)).length ?? "—";
const reason = (r) =>
  r.kind === "review" ? "Inconsistência" : "Defeito recorrente";
const unavailable =
  '<p role="alert" class="notice">Curadoria indisponível. Atualize o painel para consultar as decisões.</p>';
export function queueSummary(db) {
  const rows = db.curation;
  const latest = rows
    ?.filter((r) => !closed(r))
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
    .slice(0, 4);
  return `<section class="narrow queue-card"><h2>Pendências <button data-go="6">Ver todas ${icon("arrow-right")}</button></h2>${
    !rows
      ? unavailable
      : `
 ${[
   ["A avaliar", "inbox"],
   ["Confirmada", "check-circle-2"],
 ]
   .map(
     ([s, ic]) =>
       `<button class="metric" data-go="6" data-status="${s}">${icon(ic)}${s === "Confirmada" ? "Confirmadas" : s}<strong>${rows.filter((x) => x.status === s).length}</strong>${icon("chevron-right")}</button>`,
   )
   .join("")}
 ${latest.length ? latest.map((r) => `<button class="recent-case" data-case="${esc(r.id)}"><strong>${esc(r.prefix || "Revisar")}</strong><span>${esc(reason(r))}</span><small>${r.date ? stamp(r.date) : "Sem data"}</small></button>`).join("") : "<p>Nenhuma pendência em aberto.</p>"}`
  }</section>`;
}
export function queuePanel(db, f) {
  return `<section class="activity queue">${listTools({ action: '<button class="primary" data-go="3">Ver defeitos</button>', placeholder: "Pesquisar pendências", query: f.q, name: "status", options: ["Em aberto", "A avaliar", "Confirmada", "Resolvida", "Descartada"], value: f.status })}<div id="results"></div></section>`;
}
export function queueRows(db, f) {
  if (!db.curation) return unavailable;
  const rows = db.curation
    .filter(
      (r) =>
        (!f.status ||
          (f.status === "Em aberto" ? !closed(r) : f.status === r.status)) &&
        [r.prefix, r.category, r.description, reason(r)]
          .join(" ")
          .toLowerCase()
          .includes((f.q || "").trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(closed(a)) - Number(closed(b)) ||
        (b.date || "").localeCompare(a.date || ""),
    );
  return (
    `<div class="review-summary"><span><b>${rows.length}</b> itens</span><span>Curadoria do aplicativo · Todos os períodos</span></div>` +
    table(
      ["Viatura", "Último envio", "Motivo", "Situação", "Detalhes"],
      rows.map((r) => [
        esc(r.prefix),
        r.date ? stamp(r.date) : "Data inválida",
        esc(reason(r)) +
          (r.kind === "repeat"
            ? " · " + r.sources.length + " checklists"
            : "") +
          `<small>${gridIssue(r.description)}</small>`,
        badge(r.status),
        `<button data-case="${esc(r.id)}">Abrir</button>`,
      ]),
    )
  );
}
export function queueDetail(r, canCurate) {
  const choices = closed(r)
    ? [["A avaliar", "Reabrir"]]
    : [
        ...(r.status === "A avaliar" ? [["Confirmada", "Confirmar"]] : []),
        ["Resolvida", "Resolver"],
        ["Descartada", "Descartar"],
      ];
  return (
    badge(r.status) +
    details([
      ["Motivo", reason(r)],
      ["Categoria", r.category],
      ["Descrição", r.description],
    ]) +
    (r.updated
      ? '<p class="notice">Os registros de origem mudaram desde a última decisão. Avalie novamente.</p>'
      : "") +
    (canCurate
      ? `<div class="case-actions">${choices.map(([decision, label], i) => `<button class="${i === 0 ? "primary" : ""}" data-decide="${decision}" data-item="${r.id}">${label}</button>`).join("")}</div><p>Esta decisão fica no aplicativo e não altera a planilha nem a situação da viatura.</p>`
      : "") +
    `<h3>Registros de origem</h3>` +
    table(
      ["Linha", "Envio"],
      r.sources.map((s) => [
        esc(s.line),
        s.date ? stamp(s.date) : "Data inválida",
      ]),
    ) +
    `<h3>Histórico da equipe</h3>` +
    timeline(r.history || [])
  );
}
