import { dailyCard } from "./daily.js";
import { gridIssue } from "./components.js";
import { queueSummary, pendingCount } from "./curation.js";
import {
  esc,
  icon,
  day,
  daysAgo,
  table,
  badge,
  stamp,
  timeline,
} from "./components.js";
import { activity, distribution, responseRing } from "./charts.js";
import { recurring } from "../../packages/core/index.js";
const drawing = `<svg aria-hidden="true" class="drawing" viewBox="0 0 240 120" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">
<path opacity=".5" d="M3 102h233M10 95h217M20 20v90M219 20v90M9 28h223M10 51h221" stroke-dasharray="3 4"/>
<path d="M16 83l1-17 8-7 40-9 31-22 88 1 24 17 8 5 2 21 5 3-2 10-12 4h-6a22 22 0 0 0-44 0H79a22 22 0 0 0-44 0L16 86zM77 51l24-18h26v18zm55 0V33h31l6 18zm44 0-7-18h12l19 15v3zM84 55l-3 9 3 18h73l14-24m-42-4v28M91 86h61m-37-28h8m32 0h8M18 68h13l10-7H24m193-3h-11v10h11M17 77h14m179 0h10M102 25h70m-89 27-4-7h11v8z"/>
${[57, 181].map((x) => `<g transform="translate(${x} 87)"><circle r="17"/><circle r="11"/><circle r="4"/><circle r="8" stroke-width="4" stroke-dasharray="2 5"/></g>`).join("")}</svg>`;
export function dashboard(db, n, goal) {
  const { vehicles: v, checks: c, faults: f, log } = db;
  const start = daysAgo(n - 1),
    count = (rows) => rows.filter((r) => day(r.date) >= start).length;
  return `<div class="grid${SHEETS ? " operational" : ""}"><div class="fleet">
 <button class="total" data-go="1"><span>${SHEETS ? "Viaturas observadas" : "Frota total"}</span><strong>${v.length}</strong><span>Ver viaturas ${icon("arrow-right")}</span>${drawing}</button>
 ${
   SHEETS
     ? `<div class="sheet-summary">
 <div class="summary-title"><h3>Respostas do formulário</h3><small>${icon("clock-3")} Consulta em ${stamp(db.updated)} · Manaus</small></div>
 <div class="response-chart">${responseRing(db.summary)}<dl class="sheet-totals">
 ${[
   ["Recebidas", db.summary.total],
   ["Incluídas", db.summary.aptas],
   ["Para revisão", db.summary.revisar],
   ["Relatos preliminares", db.summary.relatos],
 ]
   .map(
     ([label, value]) =>
       `<div><dt>${label}</dt><dd>${Number(value).toLocaleString("pt-BR")}</dd></div>`,
   )
   .join("")}
 </dl></div>
 <p>A planilha não informa a situação das viaturas nem as conferências administrativas.</p>
 ${db.review.length ? `<details><summary>Linhas para revisão</summary>${db.review.map((x) => `<p>Linha ${x.line} · ${esc(x.reasons.join(", "))}</p>`).join("")}</details>` : ""}</div>`
     : distribution(v)
 }
 </div><section class="wide"><h2>Atividade dos checklists<select id="period" aria-label="Período de atividade">${[7, 14].map((d) => `<option value="${d}" ${d === n ? "selected" : ""}>Últimos ${d} dias</option>`).join("")}</select></h2>${activity(c, n, goal)}</section>
 ${SHEETS ? dailyCard(db) : ""}
 <section class="narrow"><h2>Indicadores do período</h2>
 ${[
   ["clipboard-check", "Checklists recebidos", count(c), 2],
   ["triangle-alert", "Defeitos relatados", count(f), 3],
   ["repeat-2", "Defeitos recorrentes", count(recurring(f)), 3],
   [
     "inbox",
     SHEETS ? "Pendências em aberto · total" : "Pendentes de conferência",
     SHEETS
       ? pendingCount(db)
       : count(c.filter((x) => x.status === "Pendente")),
     SHEETS ? 6 : 2,
   ],
 ]
   .map(
     ([ic, title, value, id], i) =>
       `<button class="metric" data-go="${id}" data-status="${i === 3 ? (SHEETS ? "Em aberto" : "Pendente") : ""}" data-start="${start}" data-repeat="${i === 2 ? "sim" : ""}">${icon(ic)}${title}<strong>${value}</strong>${icon("chevron-right")}</button>`,
   )
   .join("")}</section>
 <section class="wide"><h2>Últimas ocorrências<button data-go="3">Ver todas ${icon("arrow-right")}</button></h2>
 ${table(
   ["Viatura", "Ocorrência", "Situação", "Registro"],
   f
     .slice(0, 5)
     .map((r) => [
       `<button data-fault="${esc(r.id)}">${esc(r.prefix)}</button>`,
       gridIssue(r.issue),
       badge(r.status),
       stamp(r.date),
     ]),
 )}</section>
 ${SHEETS ? queueSummary(db) : `<section class="narrow"><h2>Providências<button data-go="5">Histórico ${icon("arrow-right")}</button></h2>${timeline(log.slice(0, 4))}</section>`}</div>`;
}
