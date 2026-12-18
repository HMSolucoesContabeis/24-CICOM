import writeExcelFile from "write-excel-file/universal-single-thread";
import { describe, summarize } from "./summary.js";

// Excel serial dates contain no time zone. Store Manaus wall time (UTC−4).
const timestamp = (value) => ({
  type: Number,
  value: (Date.parse(value) - 14400000) / 86400000 + 25569,
  format: "dd/mm/yyyy hh:mm",
});
const text = (value) => ({ type: String, value: String(value ?? "") });

export function excelReport(records, full, repeat) {
  const model = full ? "Analítico" : "Sintético";
  const labels = full
    ? [
        "Viatura",
        "Envio (Manaus)",
        "Categoria",
        "Componentes",
        "Observação",
        "Checklist",
        "Registro",
        "Recorrente",
        "Situação",
        "Providência",
        "Atualização (Manaus)",
      ]
    : [
        "Viatura",
        "Último envio (Manaus)",
        "Categoria",
        "Componentes",
        "Observação",
        "Registros",
        "Situação",
      ];
  const widths = [
    17,
    27,
    26,
    36,
    54,
    ...(full ? [18, 19, 17, 23, 40, 27] : [16, 23]),
  ];
  const header = labels.map((label) => ({
    ...text(label),
    backgroundColor: "#142D4C",
    color: "#FFFFFF",
    fontWeight: "bold",
    height: 28,
    alignVertical: "center",
  }));
  const data = [header];
  function add(r, { items, note, count }) {
    const cells = [
      text(r.prefix),
      timestamp(r.date),
      text(r.category),
      text(items),
      text(note),
    ];
    if (full)
      cells.push(
        text(r.checkId),
        text(r.id),
        text(repeat.has(r) ? "Sim" : "Não"),
        text(r.status),
        text(r.note),
        r.updated ? timestamp(r.updated) : text(""),
      );
    else cells.push({ type: Number, value: count }, text(r.status));
    data.push(
      cells.map((cell, i) => ({
        ...cell,
        wrap: true,
        alignVertical: "top",
        fontSize: 11,
        color: i ? "#344D66" : "#142D4C",
        ...(i === 0 ? { fontWeight: "bold" } : {}),
        backgroundColor: data.length % 2 ? "#FFFFFF" : "#EFF4F8",
      })),
    );
  }
  if (full) for (const r of records) add(r, describe(r.issue));
  else
    for (const group of summarize(records).values())
      for (const r of group.values()) add(r, r);
  return writeExcelFile(data, {
    sheet: "P4 - " + model,
    columns: widths.map((width) => ({ width })),
    stickyRowsCount: 1,
    stickyColumnsCount: 1,
    autoFilter: {
      from: { row: 1, column: 1 },
      to: { row: data.length, column: labels.length },
    },
    orientation: "landscape",
  }).toBlob();
}
