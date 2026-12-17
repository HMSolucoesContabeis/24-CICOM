import { day, daysAgo } from "./components.js";
import { fleet } from "../../packages/core/index.js";

export function distribution(vehicles) {
  const total = vehicles.length;
  const items = fleet.map((label, i) => {
    const count = vehicles.filter((v) => v.status === label).length;
    const share = total ? (count * 100) / total : 0;
    return {
      label,
      count,
      share,
      percent: total ? Math.round(share) + "%" : "—",
      tone: ["success", "info", "danger"][i],
    };
  });
  return `<div class="breakdown">
 ${ring(items, items[0].percent, "em operação")}
 ${items.map(({ label, count, percent, tone }, i) => `<button class="tile ${tone}" data-go="${i === 1 ? 3 : 1}" data-maintenance="${i === 1 ? "yes" : ""}" data-status="${i === 1 ? "" : label}"><span>${label}</span><strong>${count}</strong><small>${percent}</small></button>`).join("")}</div>`;
}

export function activity(rows, n, goal) {
  const counts = new Map();
  for (const row of rows) {
    const date = day(row.date);
    counts.set(date, (counts.get(date) || 0) + 1);
  }
  const series = Array.from({ length: n }, (_, i) => {
    const date = daysAgo(n - 1 - i);
    return {
      date,
      label: date.slice(8) + "/" + date.slice(5, 7),
      value: counts.get(date) || 0,
    };
  });
  const average = series.reduce((sum, d) => sum + d.value, 0) / n;
  const reference = goal ?? average;
  const step = Math.max(
    1,
    Math.ceil(Math.max(reference, ...series.map((d) => d.value)) / 4),
  );
  const scale = (value) => (value * 25) / step;
  const formatted = reference.toLocaleString("pt-BR", {
    maximumFractionDigits: 1,
  });
  return `<div class="chart-key"><span>Recebidos</span><span>${goal ? "Meta diária" : "Média diária"} <b>${formatted}</b></span>
 ${DEMO ? `<button id="goal">${goal ? "Editar" : "Definir"} meta</button>` : ""}</div>
 <div class="columns" style="--count:${n}">
 ${[0, 1, 2, 3, 4].map((i) => `<div class="guide" aria-hidden="true" style="bottom:${i * 25}%"><span>${step * i}</span></div>`).join("")}
 ${reference ? `<div class="reference" style="bottom:${scale(reference)}%"></div>` : ""}
 ${series
   .map(
     (
       { date, label, value },
       i,
     ) => `<button type="button" data-go="2" data-start="${date}" data-end="${date}" aria-label="${label}, ${value} checklists" title="${label} · ${value} checklists">
 <span class="column" style="height:${scale(value)}%"><b>${value}</b></span>
 <small ${n === 14 && i % 2 === 0 ? 'class="alternate"' : ""}>${label}</small></button>`,
   )
   .join("")}
 </div>`;
}

function ring(items, center, caption) {
  let offset = 0;
  const segments = items
    .map(({ share, tone }) => {
      if (!share) return "";
      const gap = share === 100 ? 0 : Math.min(0.7, share / 6);
      const length = share - gap;
      const slice = `<circle cx="60" cy="60" r="52" pathLength="100" stroke="var(--${tone})" stroke-dasharray="${length} ${100 - length}" stroke-dashoffset="${-offset - gap / 2}"/>`;
      offset += share;
      return slice;
    })
    .join("");
  return `<div class="ring" aria-hidden="true"><svg viewBox="0 0 120 120" fill="none" stroke-width="13">
 ${segments || '<circle cx="60" cy="60" r="52" stroke="var(--border)"/>'}</svg>
 <div>${center}<small>${caption}</small></div></div>`;
}

export function responseRing({ total, aptas, revisar }) {
  const included = total ? (aptas * 100) / total : 0;
  const percent = total
    ? included.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%"
    : "—";
  return ring(
    [
      { share: included, tone: "success" },
      { share: total ? (revisar * 100) / total : 0, tone: "danger" },
    ],
    percent,
    "incluídas",
  );
}
