import { day, daysAgo, icon, esc, stamp } from "./components.js";
import { describe } from "./summary.js";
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
  const groups = new Map(),
    next = new Map();
  for (const c of db.checks) {
    const sentDay = day(c.date);
    if (sentDay > date) {
      const first = next.get(c.prefix);
      if (!first || c.date < first.date) next.set(c.prefix, c);
      continue;
    }
    if (sentDay !== date) continue;
    if (!groups.has(c.prefix))
      groups.set(c.prefix, {
        prefix: c.prefix,
        date,
        checks: [],
        faults: [],
        pending: db.curation ? [] : null,
      });
    groups.get(c.prefix).checks.push(c);
  }
  for (const f of db.faults)
    if (day(f.date) === date) groups.get(f.prefix)?.faults.push(f);
  for (const p of db.curation || [])
    if (
      ["A avaliar", "Confirmada"].includes(p.status) &&
      p.sources?.some((s) => s.date && day(s.date) === date)
    )
      groups.get(p.prefix)?.pending.push(p);
  const rows = [...groups.values()];
  for (const r of rows) {
    r.checks.sort((a, b) => b.date.localeCompare(a.date));
    const initial = r.checks[0].kmInitial;
    const first = next.get(r.prefix);
    r.kmFinal = Number.isSafeInteger(first?.kmInitial) ? first.kmInitial : null;
    r.kmDate = first ? day(first.date) : null;
    const delta =
      r.kmFinal !== null && Number.isSafeInteger(initial)
        ? r.kmFinal - initial
        : null;
    r.inconsistent = delta !== null && delta < 0;
    r.distance = r.inconsistent ? null : delta;
  }
  return rows.sort((a, b) => b.checks[0].date.localeCompare(a.checks[0].date));
}
const br = (d) => d.split("-").reverse().join("/");
const formatKm = (value) =>
  Number.isSafeInteger(value) ? value.toLocaleString("pt-BR") : "—";
const km = (c) => formatKm(c.kmInitial);
function mileageCells(r) {
  const source = r.kmDate
    ? "Primeiro checklist de " + br(r.kmDate)
    : "Sem checklist posterior";
  return `<td title="${source}">${formatKm(r.kmFinal)}</td><td>${r.inconsistent ? '<span class="km-warning" title="KM final inferior ao KM inicial">Inconsistente</span>' : formatKm(r.distance)}</td>`;
}
const time = (c) => stamp(c.date).slice(-5);
export const pdfButton = (prefix, date, label = "") =>
  `<button class="individual" data-individual="${esc(prefix)}" data-date="${date}" title="Visualizar PDF" aria-label="Visualizar PDF de ${esc(prefix)} em ${br(date)}">${icon("file-down")}${label}</button>`;
export function dailyCard(db) {
  const today = daysAgo(0),
    date = chosen || today,
    rows = dailyVehicles(db, date),
    count = rows.length;
  const last = Math.max(0, Math.ceil(count / 8) - 1);
  page = Math.min(last, Math.max(0, page));
  const arrow = (next, attr, disabled, label) =>
    `<button ${attr} ${disabled ? "disabled" : ""} aria-label="${label}">${icon(next ? "chevron-right" : "chevron-left")}</button>`;
  return `<section class="daily"><div class="day-head"><h2>Viaturas do dia</h2><div>${arrow(false, 'data-step="-1"', date <= "2000-01-01", "Dia anterior")}<input type="date" id="fleet-day" min="2000-01-01" max="${today}" value="${date}" aria-label="Data dos envios em Manaus">${arrow(true, 'data-step="1"', date >= today, "Próximo dia")}</div></div>
 ${
   count
     ? `<div class="day-scroll"><table><thead><tr>${["Viatura", "Policial", "Último envio", "KM inicial", "KM final", "KM rodados", "Checklists", "Relatos", "PDF"].map((x) => "<th>" + x + "</th>").join("")}</tr></thead><tbody>${rows
         .slice(page * 8, page * 8 + 8)
         .map(
           (r) =>
             `<tr><td><button data-vehicle="${esc(r.prefix)}" data-date="${date}">${esc(r.prefix)}</button></td><td class="officer">${esc(db.officers?.[r.checks[0].id] || "—")}</td><td>${time(r.checks[0])}</td><td>${km(r.checks[0])}</td>${mileageCells(r)}<td>${r.checks.length}</td><td>${r.faults.length}</td><td>${pdfButton(r.prefix, date)}</td></tr>`,
         )
         .join("")}</tbody></table></div>`
     : '<p class="empty">Nenhum checklist incluído neste dia.</p>'
 }
 <div class="day-foot"><span>${count} viatura${count === 1 ? "" : "s"}</span>${last ? `<div>${arrow(false, 'data-turn="-1"', !page, "Página anterior")}${page + 1}/${last + 1}${arrow(true, 'data-turn="1"', page === last, "Próxima página")}</div>` : ""}${count ? `<button data-zip data-date="${date}">Baixar PDFs (.zip)</button>` : ""}<button data-go="1">Ver todas ${icon("arrow-right")}</button></div></section>`;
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
      d.date,
    );
    return;
  } else if (d.individual || "zip" in d) {
    b.disabled = true;
    openReport(db, d.date, d.individual)
      .catch(() => {
        const el = document.createElement("p");
        el.role = "alert";
        el.textContent = "Falha ao gerar o arquivo. Tente novamente.";
        b.parentNode.append(el);
      })
      .finally(() => (b.disabled = false));
    return;
  } else return false;
  render();
}
export async function vehiclePDF(r, model) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  doc.setProperties({ title: "24ª CICOM - " + r.prefix + " - " + br(r.date) });
  const navy = [20, 45, 76],
    gray = [70, 92, 115];
  function grid(head, body, widths) {
    autoTable(doc, {
      head: [head],
      body,
      theme: "grid",
      margin: { top: 44, left: 15, right: 15, bottom: 20 },
      startY: doc.lastAutoTable ? doc.lastAutoTable.finalY + 7 : 44,
      rowPageBreak: "avoid",
      styles: {
        fontSize: 9,
        cellPadding: 2.6,
        lineColor: [209, 217, 226],
        textColor: navy,
      },
      headStyles: { fillColor: navy, textColor: 255 },
      columnStyles: Object.fromEntries(
        widths.map((cellWidth, i) => [i, { cellWidth }]),
      ),
    });
  }
  grid(
    ["Envio", "Turno", "KM inicial", "Relatos"],
    r.checks.map((c) => [
      time(c),
      c.shift || "—",
      km(c),
      r.faults.filter((f) => f.checkId === c.id).length,
    ]),
    [26, 94, 32, 28],
  );
  if (r.faults.length)
    grid(
      ["Envio", "Categoria", "Descrição"],
      r.faults.map((f) => {
        const { items, note } = describe(f.issue);
        return [time(f), f.category, [items, note].filter(Boolean).join(" — ")];
      }),
      [26, 46, 108],
    );
  if (r.pending?.length)
    grid(
      ["Pendência do dia", "Situação atual"],
      r.pending.map((p) => [p.category + " — " + p.description, p.status]),
      [140, 40],
    );
  else
    grid(
      ["Pendências vinculadas"],
      [[r.pending ? "Nenhuma em aberto." : "Consulta indisponível."]],
      [180],
    );
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc
      .setTextColor(...navy)
      .setFont("helvetica", "bold")
      .setFontSize(10)
      .text("24ª CICOM", 15, 16);
    doc
      .setFont("helvetica", "normal")
      .setFontSize(9)
      .text("Polícia Militar do Amazonas", 195, 16, { align: "right" });
    doc.setDrawColor(...navy).line(15, 20, 195, 20);
    doc
      .setFont("helvetica", "bold")
      .setFontSize(16)
      .text("Relatório Individual de Viatura", 15, 29);
    doc.setFontSize(11).text(r.prefix + (model ? "  /  " + model : ""), 15, 37);
    doc
      .setFont("helvetica", "normal")
      .setTextColor(...gray)
      .setFontSize(9)
      .text(br(r.date) + "  ·  Manaus", 195, 37, { align: "right" });
    doc
      .line(15, 281, 195, 281)
      .setFontSize(8)
      .text(
        "Monitoramento da frota  |  24ª CICOM     ·     Horários de envio em Manaus",
        15,
        287,
      )
      .text(i + " / " + pages, 195, 287, { align: "right" });
  }
  return new Uint8Array(doc.output("arraybuffer"));
}
async function openReport(db, date, prefix) {
  const files = {},
    suffix = br(date).replaceAll("/", "-");
  for (const r of dailyVehicles(db, date)) {
    if (prefix && prefix !== r.prefix) continue;
    files[
      "24CICOM_" + r.prefix.replace(/[^A-Z0-9-]/gi, "_") + "_" + suffix + ".pdf"
    ] = await vehiclePDF(
      r,
      db.vehicles.find((v) => v.prefix === r.prefix)?.model,
    );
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
    view.innerHTML = `<div><strong>${esc(prefix)} · ${br(date)}</strong><a target="_blank" rel="noopener noreferrer">Nova aba</a><button type="button" aria-label="Fechar PDF">×</button></div><iframe title="Relatório individual de viatura"></iframe>`;
    const close = view.querySelector("button");
    close.onclick = () => view.close();
    view.querySelector("a").href = a.href;
    a.textContent = "Baixar PDF";
    close.before(a);
    view.querySelector("iframe").src = a.href;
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
