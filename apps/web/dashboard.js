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
import { fleet, recurring } from "../../packages/core/index.js";
const drawing = `<svg class="drawing" viewBox="0 0 240 120" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">
<path opacity=".5" d="M3 102h233M10 95h217M20 20v90M219 20v90M9 28h223M10 51h221" stroke-dasharray="3 4"/>
<path d="M16 83l1-17 8-7 40-9 31-22 88 1 24 17 8 5 2 21 5 3-2 10-12 4h-6a22 22 0 0 0-44 0H79a22 22 0 0 0-44 0L16 86zM77 51l24-18h26v18zm55 0V33h31l6 18zm44 0-7-18h12l19 15v3zM84 55l-3 9 3 18h73l14-24m-42-4v28M91 86h61m-37-28h8m32 0h8M18 68h13l10-7H24m193-3h-11v10h11M17 77h14m179 0h10M102 25h70m-89 27-4-7h11v8z"/>
${[57, 181].map((x) => `<g transform="translate(${x} 87)"><circle r="17"/><circle r="11"/><circle r="4"/><circle r="8" stroke-width="4" stroke-dasharray="2 5"/></g>`).join("")}</svg>`;
function chart(rows, n) {
  const vals = Array.from({ length: n }, (_, i) => {
    const d = daysAgo(n - 1 - i);
    return [
      d.slice(8) + "/" + d.slice(5, 7),
      rows.filter((r) => day(r.date) === d).length,
    ];
  });
  const max = Math.max(
    4,
    Math.ceil(Math.max(...vals.map((v) => v[1])) / 4) * 4,
  );
  const points = vals.map(([, v], i) => [
    (i * 560) / (n - 1),
    144 - (v * 144) / max,
  ]);
  return `<div class="plot"><svg viewBox="0 0 560 144" preserveAspectRatio="none" role="img" aria-label="${vals.join("; ")}">
 ${[0, 36, 72, 108, 144].map((y) => `<path d="M0 ${y}h560" stroke="#d1dce6" stroke-dasharray="4 3"/>`).join("")}
 <polygon points="0,144 ${points.join(" ")} 560,144" fill="#e3effb" opacity=".8"/>
 <polyline points="${points.join(" ")}" fill="none" stroke="#1663a5" stroke-width="3" vector-effect="non-scaling-stroke"/>
 </svg>${points.map(([x, y], i) => `<b title="${vals[i][1]} checklists" style="left:${x / 5.6}%;top:${y / 1.44}%"></b>${n === 7 || i % 2 === 1 ? `<small style="left:${x / 5.6}%">${vals[i][0]}</small>` : ""}`).join("")}${[0, 1, 2, 3, 4].map((i) => `<em style="top:${i * 25}%">${max - (i * max) / 4}</em>`).join("")}</div>`;
}
export function dashboard(db, n) {
  const { vehicles: v, checks: c, faults: f, log } = db;
  const start = daysAgo(n - 1),
    count = (rows) => rows.filter((r) => day(r.date) >= start).length;
  return `<div class="grid">
 <button class="total" data-go="1"><span>${icon("car-front")} Frota total</span><strong>${v.length}</strong><span>Ver viaturas ${icon("arrow-right")}</span>${drawing}</button>
 ${fleet
   .map((s, i) => {
     const num = v.filter((x) => x.status === s).length,
       pct = Math.round((num * 100) / (v.length || 1));
     return `<button class="tile ${["green", "gold", "red"][i]}" data-go="${i === 1 ? 6 : 1}" data-status="${i === 1 ? "" : s}"><span>${icon(["check-circle-2", "wrench", "circle-off"][i])}${s}</span><strong>${num}</strong><small>${pct}% da frota</small><div class="bar"><div style="width:${pct}%"></div></div></button>`;
   })
   .join("")}
 <section class="wide"><h2>${icon("activity")} Atividade dos checklists<select id="period" aria-label="Período de atividade">${[7, 14].map((d) => `<option value="${d}" ${d === n ? "selected" : ""}>Últimos ${d} dias</option>`).join("")}</select></h2>${chart(c, n)}</section>
 <section class="narrow"><h2>${icon("chart-column")} Indicadores do período</h2>
 ${[
   ["clipboard-check", "Checklists recebidos", count(c), 2],
   ["triangle-alert", "Defeitos relatados", count(f), 5],
   ["repeat-2", "Defeitos recorrentes", count(recurring(f)), 5],
   [
     "inbox",
     "Pendentes de conferência",
     count(c.filter((x) => x.status === "Pendente")),
     4,
   ],
 ]
   .map(
     ([ic, title, value, id], i) =>
       `<button class="metric" data-go="${id}" data-start="${start}" data-repeat="${i === 2 ? "sim" : ""}">${icon(ic)}${title}<strong>${value}</strong>${icon("chevron-right")}</button>`,
   )
   .join("")}</section>
 <section class="wide"><h2>${icon("clock-3")} Últimas ocorrências<button data-go="5">Ver todas ${icon("arrow-right")}</button></h2>
 ${table(
   ["Viatura", "Ocorrência", "Situação", "Registro"],
   f
     .slice(0, 5)
     .map((r) => [
       `<button data-fault="${esc(r.id)}">${esc(r.prefix)}</button>`,
       esc(r.issue),
       badge(r.status),
       stamp(r.date),
     ]),
 )}</section>
 <section class="narrow"><h2>${icon("history")} Providências<button data-go="8">Histórico ${icon("arrow-right")}</button></h2>${timeline(log.slice(0, 4))}</section></div>`;
}
