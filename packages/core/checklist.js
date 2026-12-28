const sections = [
  [16, "Equipamentos básicos"],
  [26, "Sistema elétrico"],
  [30, "Ambiente interno"],
  [37, "Sistema mecânico"],
  [43, "Pneus"],
  [54, "Sistema embarcado"],
  [64, "Carroceria"],
];
const clean = (value) => String(value ?? "").trim();
const normalized = (value) =>
  clean(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[.]+$/, "")
    .trim();

export function checklist73(header, cells, line, exceptions) {
  if (
    header.length !== 73 ||
    header[0] !== "Carimbo de data/hora" ||
    header[1] !== "VTR" ||
    header[2] !== "TURNO" ||
    header[5] !== "NOME DE GUERRA" ||
    !sections.every(
      ([end]) =>
        header[end] === "ENUMERE E DESCREVA AS ALTERAÇÕES ENCONTRADAS.",
    )
  )
    throw Error("Estrutura de checklist incompatível");
  const original = Object.fromEntries(
    header.map((h, i) => [
      String(i + 1).padStart(2, "0") + " · " + h,
      cells[i] ?? "",
    ]),
  );
  const prefix = clean(cells[1])
    .toUpperCase()
    .replace(/\s*-\s*/g, "-");
  const reasons = [];
  if (!/^[A-Z0-9-]{2,20}$/.test(prefix)) reasons.push("Revisar viatura");
  if (cells.some((v) => /\bteste\b/i.test(clean(v))))
    reasons.push("Possível teste");
  const reports = [];
  const ignored = new Set([
    "",
    "sem alteracao",
    "sem alteracoes",
    "s.a",
    "s/a",
    ...exceptions.map(normalized),
  ]);
  let first = 8;
  for (const [end, category] of sections) {
    const details = [];
    for (let j = first; j < end; j++) {
      if (["com alteracao", "careca"].includes(normalized(cells[j])))
        details.push(header[j] + " · " + clean(cells[j]));
    }
    const note = clean(cells[end]);
    if (!ignored.has(normalized(note))) {
      if (/^[\d\s.-]+$/.test(note))
        reasons.push("Observação ambígua em " + category);
      else details.push(note);
    }
    if (details.length)
      reports.push({ slot: end + 1, category, issue: details.join(" · ") });
    first = end + 1;
  }
  return {
    prefix,
    kmInitial:
      header[6] === "KM INICIAL" &&
      /^(?:[0-9]{1,7}|[0-9]{1,3}(?:\.[0-9]{3}){1,2})$/.test(clean(cells[6])) &&
      (typeof cells[6] !== "number" || Number.isInteger(cells[6]))
        ? Number(clean(cells[6]).replaceAll(".", ""))
        : null,
    driver: clean(cells[5]),
    shift: clean(cells[2]),
    original,
    reports,
    issue: reports.map((r) => r.category + " — " + r.issue).join(" | "),
    reasons,
    line,
  };
}
