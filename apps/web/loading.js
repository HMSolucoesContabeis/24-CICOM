const line = (size = "") => `<i class="${size}"></i>`;
const rows = (count, cells) =>
  `<div class="sk-list">${`<div>${cells}</div>`.repeat(count)}</div>`;
const pairs = (count) => rows(count, line("short") + line());
function overview() {
  return `<div class="grid${SHEETS ? " operational" : ""}">
 <div class="fleet">
 <div class="sk-total">${line("short")}${line("number")}${line("short")}</div>
 <div class="sk-panel">${line("heading-line")}<div class="sk-summary"><div class="sk-ring"></div>${pairs(3)}</div></div>
 </div>
 <section class="wide sk-panel">${line("heading-line")}<div class="sk-chart">${[48, 73, 56, 86, 64, 71, 43].map((height) => `<i style="height:${height}%"></i>`).join("")}</div></section>
 ${SHEETS ? `<section class="sk-panel daily">${line("heading-line")}${pairs(8)}</section>` : ""}
 <section class="narrow sk-panel">${line("heading-line")}${pairs(4)}</section>
 <section class="wide sk-panel">${line("heading-line")}${pairs(5)}</section>
 <section class="narrow sk-panel">${line("heading-line")}${pairs(3)}</section>
 </div>`;
}
function table(page) {
  const count = [0, 8, 8, 5, 6, 0, 5, 3][page];
  const fields = Array.from({ length: count }, (_, i) =>
    line(i === 0 ? "key" : i === count - 1 ? "action" : ""),
  ).join("");
  return `<section class="sk-table">
 <div class="sk-tools">${page === 4 ? line("tool") : ""}${line("search")}${line("tool")}</div>
 ${rows(10, fields)}</section>`;
}
export function skeleton(page, title) {
  const content =
    page === 0
      ? overview()
      : page === 5
        ? `<section class="sk-panel">${line("heading-line")}${pairs(8)}</section>`
        : table(page);
  return `<div class="heading"><h1>${title}</h1></div><div class="skeleton" aria-hidden="true">${content}</div>`;
}
