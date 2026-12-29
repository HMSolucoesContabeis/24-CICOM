import { PDFDocument, StandardFonts, rgb, PDFString } from "pdf-lib";
import template from "./matriz.pdf";

// Indexes in the fingerprint-validated A:BU schema. A group is OK only
// when every mapped component was explicitly checked without a defect.
const grid = [
  [10, 29, 11, 8, 12, null, null, [18, 49, 51], 50, null, null, null, null],
  [
    35,
    null,
    36,
    34,
    null,
    [19, 20, 21, 22, 23, 24, 25],
    27,
    [44, 45, 46, 47],
    53,
    52,
    null,
    null,
    60,
  ],
  [38, 39, 40, 41, 42, null, null, null, 63, 28, null, null, null],
];
const notes = [16, 26, 30, 37, 43, 54, 64];
const local = (d) =>
  new Date(d).toLocaleString("pt-BR", {
    timeZone: "America/Manaus",
    dateStyle: "short",
    timeStyle: "medium",
  });
const km = (n) => (Number.isSafeInteger(n) ? n.toLocaleString("pt-BR") : "—");
const norm = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[.]+$/, "");
const status = (s) =>
  ["sem alteracao", "sem alteracoes", "s/a", "s.a", "ok"].includes(norm(s))
    ? "ok"
    : ["com alteracao", "com alteracoes", "careca"].includes(norm(s))
      ? "bad"
      : null;
const color = rgb(0.07, 0.18, 0.31),
  red = rgb(0.71, 0.09, 0.14),
  light = rgb(0.85, 0.89, 0.93);
export async function vehiclePDF(r) {
  const source = await PDFDocument.load(template.slice());
  const doc = await PDFDocument.create();
  const [form] = await doc.copyPages(source, [0]);
  doc.addPage(form);
  doc.setTitle("24ª CICOM · " + r.prefix + " · " + local(r.date));
  const regular = await doc.embedFont(StandardFonts.Helvetica),
    bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const allowed = new Set(regular.getCharacterSet());
  const clean = (s) =>
    Array.from(String(s ?? ""))
      .map((c) =>
        allowed.has(c.codePointAt(0))
          ? c
          : c === "\n"
            ? "\n"
            : c === "\t" || c === "\r"
              ? " "
              : "[U+" + c.codePointAt(0).toString(16) + "]",
      )
      .join("");
  let page = doc.getPage(0);
  function put(
    value,
    x,
    y,
    size = 9,
    font = regular,
    ink = color,
    width = 550,
  ) {
    let text = clean(value).replace(/\n/g, " ");
    size = Math.max(
      6,
      Math.min(size, width / (font.widthOfTextAtSize(text, 1) || 1)),
    );
    if (font.widthOfTextAtSize(text, size) > width) {
      text = text.slice(0, Math.ceil(width / size) * 6);
      while (text && font.widthOfTextAtSize(text + "...", size) > width)
        text = text.slice(0, -1);
      text += "...";
    }
    page.drawText(text, { x, y: page.getHeight() - y, size, font, color: ink });
  }
  const val = (i) => String(r.answers[i]?.[1] ?? "").trim();
  const date = local(r.date),
    who = [val(4), val(5)].filter(Boolean).join(" ");
  put(date.split(",")[0], 31, 138, 10, bold);
  put(r.prefix, 167, 138, 10, bold);
  put(val(2), 440, 138, 9, bold, color, 124);
  put(km(r.kmInitial), 303, 165, 10, bold);
  put(km(r.kmFinal), 440, 165, 10, bold, r.inconsistent ? red : color);
  put(
    r.inconsistent ? "Inconsistente" : km(r.distance),
    31,
    191,
    10,
    bold,
    r.inconsistent ? red : color,
  );
  put(val(7), 105, 245, 8, bold, color, 92);
  const fuel = { vazio: 0, "1/4": 2, "1/2": 4, "3/4": 6, full: 8, cheio: 8 }[
    norm(val(7))
  ];
  if (Number.isInteger(fuel) && fuel > 0)
    page.drawRectangle({
      x: 32,
      y: page.getHeight() - 258,
      width: 21 * fuel - 1,
      height: 7,
      color,
    });
  for (const [col, items] of grid.entries())
    items.forEach((item, i) => {
      if (!item) return;
      const states = [item].flat().map((n) => status(val(n)));
      const y = (i < 5 ? 434 : 515) + (i < 5 ? i : i - 5) * 13.46;
      if (states.includes("bad")) put("X", 178 + 181.4 * col, y, 9, bold, red);
      else if (states.every((v) => v === "ok"))
        put("X", 141.4 + 181.4 * col, y, 8, bold);
    });
  for (const [n, x, y] of [
    [56, 97, 334],
    [57, 244, 334],
    [55, 367, 313],
  ])
    if (status(val(n)) === "bad") put("!", x, y, 10, bold, red);
  const defects = r.answers.flatMap(([key], i) =>
    i >= 8 && i <= 64 && !notes.includes(i) && status(val(i)) === "bad"
      ? [key.match(/\[(.*?)\]/)?.[1] || key.slice(5)]
      : [],
  );
  put(
    "Envio: " +
      date +
      " · Manaus    |    " +
      r.id +
      "    |    Responsável pelo envio: " +
      who,
    31,
    639,
    9,
    bold,
    color,
    530,
  );
  put(
    "Alterações: " + (defects.join(", ") || "ver respostas do formulário"),
    31,
    654,
    8,
    regular,
    defects.length ? red : color,
    530,
  );
  put(
    notes
      .map(val)
      .filter((s) => s && status(s) !== "ok")
      .join(" · "),
    31,
    669,
    8,
    regular,
    color,
    530,
  );
  put(
    r.nextDate
      ? "KM final baseado no próximo envio: " + local(r.nextDate) + " (Manaus)."
      : "Sem checklist posterior para apurar o KM final.",
    31,
    684,
    8,
  );
  put(
    "Respostas e anexos nas páginas seguintes. Campos sem informação permanecem em branco.",
    31,
    698,
    8,
  );
  function wrap(text, w) {
    const lines = [];
    for (const para of clean(text).split("\n")) {
      let line = "",
        len = 0;
      for (const c of para) {
        const size = regular.widthOfTextAtSize(c, 9);
        if (len + size > w) {
          lines.push(line);
          line = "";
          len = 0;
        }
        line += c;
        len += size;
      }
      lines.push(line);
    }
    return lines;
  }
  let top = 0;
  function next() {
    page = doc.addPage([595.28, 841.89]);
    put("24ª CICOM    /    Respostas do checklist", 30, 42, 15, bold);
    put(
      r.prefix + "   ·   " + date + "   ·   Manaus   ·   " + r.id,
      30,
      62,
      10,
    );
    top = 83;
  }
  next();
  for (const [i, [name, answer]] of r.answers.entries()) {
    if (answer == null || answer === "") continue;
    let value = String(answer);
    if (i === 0) value = date;
    if (
      i === 70 &&
      typeof answer === "number" &&
      answer > 36526 &&
      answer < 109575
    )
      value = local((answer - 25569) * 86400000 + 14400000);
    const label = name.replace(/^\d+ · /, "");
    const key = notes.includes(i)
      ? [
          "Equipamentos",
          "Elétrica",
          "Interior",
          "Mecânica",
          "Pneus",
          "Sistema embarcado",
          "Carroceria",
        ][notes.indexOf(i)] + " · observações"
      : label;
    const left = wrap(key, 250),
      right = wrap(value, 267);
    const links =
      i >= 65 && i <= 69
        ? value.match(/https:\/\/drive\.google\.com\/[^\s,]+/g) || []
        : [];
    let annotation = 0;
    for (let line = 0; line < Math.max(left.length, right.length); line++) {
      if (top > 784) next();
      if (line === 0)
        page.drawLine({
          start: { x: 30, y: 842 - top + 1 },
          end: { x: 565, y: 842 - top + 1 },
          color: light,
          thickness: 0.55,
        });
      put(left[line] || "", 30, top + 11, 9, regular, color, 252);
      put(
        right[line] || "",
        292,
        top + 11,
        9,
        regular,
        status(value) === "bad" ? red : color,
        270,
      );
      top += 14;
    }
    for (const url of links) {
      if (top > 784) next();
      put(
        "Abrir imagem " + ++annotation + " no Drive",
        292,
        top + 11,
        9,
        bold,
        rgb(0.01, 0.32, 0.58),
      );
      const link = doc.context.register(
        doc.context.obj({
          Type: "Annot",
          Subtype: "Link",
          Rect: [292, 842 - top - 14, 445, 842 - top],
          Border: [0, 0, 0],
          A: {
            Type: "Action",
            S: "URI",
            URI: PDFString.of(
              encodeURI(url).replaceAll("(", "%28").replaceAll(")", "%29"),
            ),
          },
        }),
      );
      page.node.addAnnot(link);
      top += 14;
    }
    top += 3;
  }
  for (const [i, p] of doc.getPages().entries()) {
    page = p;
    put(
      "24ª CICOM   ·   Uso interno     |     " +
        r.prefix +
        "     ·     " +
        r.id,
      30,
      818,
      8,
    );
    put(i + 1 + " / " + doc.getPageCount(), 520, 818, 8, bold);
  }
  return doc.save({ useObjectStreams: false });
}
