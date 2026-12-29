import { shortShift } from "./shift.js";
import { day, daysAgo, icon, esc, stamp } from "./components.js";
import { services } from "../../packages/core/services.js";
let chosen,
  page = 0;
export function selectDay(value) {
  chosen =
    value && value <= daysAgo(0) && /^\d{4}-\d\d-\d\d$/.test(value)
      ? value
      : null;
  page = 0;
}
export function dailyVehicles(db, date) {
  const counts = new Map();
  for (const f of db.faults)
    counts.set(f.checkId, (counts.get(f.checkId) || 0) + 1);
  return services(db.checks, date).map((row) => ({
    ...row,
    prefix: row.check.prefix,
    reportCount: counts.get(row.check.id) || 0,
  }));
}
const br = (d) => d.split("-").reverse().join("/");
const formatKm = (value) =>
  Number.isSafeInteger(value) ? value.toLocaleString("pt-BR") : "—";
const km = (c) => formatKm(c.kmInitial);
function mileageCells(r) {
  const source = r.nextDate
    ? "Próximo envio: " + stamp(r.nextDate)
    : "Sem checklist posterior";
  return `<td title="${source}">${formatKm(r.kmFinal)}</td><td>${r.inconsistent ? '<span class="km-warning" title="KM final inferior ao KM inicial">Inconsistente</span>' : formatKm(r.distance)}</td>`;
}
const time = (c) => stamp(c.date).slice(-5);
export const pdfButton = ({ id, prefix, date }, label = "") =>
  `<button class="individual" data-individual="${esc(id)}" data-date="${day(date)}" title="Visualizar e imprimir PDF" aria-label="Visualizar PDF de ${esc(prefix)} em ${stamp(date)}">${icon("file-down")}${label}</button>`;
export function dailyCard(db) {
  const today = daysAgo(0),
    date = chosen || today,
    rows = dailyVehicles(db, date),
    count = rows.length,
    vehicles = new Set(rows.map((r) => r.prefix)).size;
  const last = Math.max(0, Math.ceil(count / 8) - 1);
  page = Math.min(last, Math.max(0, page));
  const arrow = (next, attr, disabled, label) =>
    `<button ${attr} ${disabled ? "disabled" : ""} aria-label="${label}">${icon(next ? "chevron-right" : "chevron-left")}</button>`;
  return `<section class="daily"><div class="day-head"><h2>Viaturas do dia</h2><div>${arrow(false, 'data-step="-1"', date <= "2000-01-01", "Dia anterior")}<input type="date" id="fleet-day" min="2000-01-01" max="${today}" value="${date}" aria-label="Data dos envios em Manaus">${arrow(true, 'data-step="1"', date >= today, "Próximo dia")}</div></div>
 ${
   count
     ? `<div class="day-scroll"><table><thead><tr>${["Viatura", "Policial", "Envio", "KM inicial", "KM final", "KM rodados", "Turno", "Relatos", "PDF"].map((x) => "<th>" + x + "</th>").join("")}</tr></thead><tbody>${rows
         .slice(page * 8, page * 8 + 8)
         .map(
           (r) =>
             `<tr><td><button data-vehicle="${esc(r.prefix)}" data-service="${esc(r.check.id)}" data-date="${date}">${esc(r.prefix)}</button></td><td class="officer">${esc(db.officers?.[r.check.id] || "—")}</td><td>${time(r.check)}</td><td>${km(r.check)}</td>${mileageCells(r)}<td class="shift-cell" title="${esc(r.check.shift || "—")}">${esc(shortShift(r.check.shift || "—"))}</td><td>${r.reportCount}</td><td>${pdfButton(r.check)}</td></tr>`,
         )
         .join("")}</tbody></table></div>`
     : '<p class="empty">Nenhum checklist incluído neste dia.</p>'
 }
 <div class="day-foot"><span>${vehicles} viatura${vehicles === 1 ? "" : "s"} · ${count} serviço${count === 1 ? "" : "s"}</span>${last ? `<div>${arrow(false, 'data-turn="-1"', !page, "Página anterior")}${page + 1}/${last + 1}${arrow(true, 'data-turn="1"', page === last, "Próxima página")}</div>` : ""}${count ? `<button data-zip data-date="${date}">Baixar PDFs (.zip)</button>` : ""}<button data-go="1">Ver todas ${icon("arrow-right")}</button></div></section>`;
}
export function dailyAction(b, db, render, detail) {
  const d = b.dataset;
  if (d.step)
    selectDay(
      day(
        Date.parse(
          b.closest("section").querySelector("input").value + "T12:00Z",
        ) +
          Number(d.step) * 86400000,
      ),
    );
  else if (d.turn) page += Number(d.turn);
  else if (d.vehicle) {
    detail(
      db.vehicles.find((v) => v.prefix === d.vehicle),
      1,
      null,
      d.service,
    );
    return;
  } else if (d.individual || "zip" in d) {
    b.disabled = true;
    openReport(db, d.date, d.individual)
      .catch(() => {
        const el = document.createElement("p");
        el.role = "alert";
        el.textContent =
          "Falha ao gerar o arquivo. Atualize e tente novamente.";
        b.parentNode.append(el);
      })
      .finally(() => (b.disabled = false));
    return;
  } else return false;
  render();
}
async function openReport(db, date, id) {
  const check = id ? db.checks.find((c) => c.id === id) : null;
  if (id && !check) throw Error();
  const { records } = await (
    await import("./service.js")
  ).request({ action: "report", date, id: id ?? null, sent: check?.date });
  const { vehiclePDF } = await import("./matrix.js");
  const files = {},
    suffix = br(date).replaceAll("/", "-"),
    prefix = check?.prefix;
  for (const r of records) {
    const clock = stamp(r.date).slice(-5).replace(":", "h");
    const name =
      "24CICOM_" + r.prefix + "_" + suffix + "_" + clock + "_" + r.id + ".pdf";
    files[name] = await vehiclePDF(r);
  }
  const first = Object.keys(files)[0];
  if (!first) throw Error();
  const bytes = prefix
    ? files[first]
    : (await import("fflate")).zipSync(files, { level: 0 });
  const a = document.createElement("a");
  a.download = prefix ? first : "24CICOM_" + suffix + ".zip";
  a.href = URL.createObjectURL(
    new Blob([bytes], { type: prefix ? "application/pdf" : "application/zip" }),
  );
  if (prefix) {
    const view = document.createElement("dialog");
    view.className = "pdf-view";
    view.setAttribute("aria-label", "PDF de " + prefix);
    view.innerHTML = `<div><strong>${esc(prefix)} · ${stamp(check.date)}</strong><a target="_blank" rel="noopener noreferrer">Nova aba</a><button type="button" aria-label="Fechar PDF">×</button></div><iframe title="Relatório individual de viatura"></iframe>`;
    const close = view.querySelector("button");
    close.onclick = () => view.close();
    view.querySelector("a").href = a.href;
    a.textContent = "Baixar PDF";
    close.before(a);
    const frame = view.querySelector("iframe");
    const print = document.createElement("button");
    print.textContent = "Imprimir";
    print.className = "print-service";
    print.onclick = () => {
      try {
        frame.contentWindow.focus();
        frame.contentWindow.print();
      } catch {
        view.querySelector("a").click();
      }
    };
    a.before(print);
    frame.src = a.href;
    view.onclose = () => {
      URL.revokeObjectURL(a.href);
      view.remove();
    };
    document.body.append(view);
    view.showModal();
    return;
  }
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
