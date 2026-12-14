import { allowed, recurring } from "../../packages/core/index.js";
import { esc, day, stamp, table, select } from "./components.js";

export function activities(db) {
  const repeats = new Set(recurring(db.faults));
  return [
    ...db.faults.map((r) => ({
      r,
      kind: "fault",
      label: r.category,
      description: r.issue,
      done: r.status === "Liberada",
      repeat: repeats.has(r),
    })),
    ...(db.tasks || []).map((r) => ({
      r,
      kind: "task",
      label: "Pendência administrativa",
      description: r.title,
      done: r.status === "Resolvida",
    })),
    ...db.checks
      .filter((r) => r.status === "Pendente" || r.review)
      .map((r) => ({
        r,
        kind: "check",
        label: "Conferência",
        description: r.driver,
        done: r.status === "Conferido",
      })),
  ].sort(
    (a, b) =>
      Number(a.done) - Number(b.done) ||
      Date.parse(b.r.date) - Date.parse(a.r.date),
  );
}
export function activityPanel(db, user, filters) {
  const categories = [...new Set(activities(db).map((a) => a.label))].sort();
  const scope = filters.repeat
    ? "Recorrências do período"
    : filters.start
      ? "Defeitos do período"
      : filters.maintenance
        ? "Em manutenção"
        : filters.pending
          ? "Pendências abertas"
          : "";
  return `<section class="activity"><div class="activity-tools">
 ${allowed(user.role, "createTask") ? '<button class="primary" id="new-task">Nova pendência</button>' : ""}
 <input type="search" aria-label="Pesquisar atividades" placeholder="Pesquisar atividades" id="activity-search" value="${esc(filters.q)}">
 ${select("category", "", categories, filters.category).replace("<select ", '<select aria-label="Filtrar por categoria" ').replace(">Todos<", ">Todas as categorias<")}
 </div>${scope ? `<button data-go="5"> ${scope} · Limpar filtro ×</button>` : ""}<div id="results"></div></section>`;
}
export function activityRows(db, user, f) {
  const q = (f.q || "").toLowerCase().trim();
  const filtered = activities(db).filter(
    ({ r, kind, label, description, done, repeat }) =>
      (!f.pending || (!done && kind !== "fault")) &&
      (!f.maintenance ||
        (kind === "fault" &&
          ["Em manutenção", "Aguardando peça"].includes(r.status))) &&
      (!f.start || (kind === "fault" && day(r.date) >= f.start)) &&
      (!f.repeat || repeat) &&
      (!f.category || label === f.category) &&
      [r.prefix, r.id, label, description, r.status, r.owner, r.note]
        .join(" ")
        .toLowerCase()
        .includes(q),
  );
  return table(
    ["Viatura", "Data", "Categoria", "Situação", "Detalhes"],
    filtered.map(({ r, kind, label, description, done, repeat }) => {
      const permitted =
        kind === "fault"
          ? !done && allowed(user.role, "update", "Liberada")
          : kind === "task"
            ? allowed(user.role, "moveTask", done ? "Aberta" : "Resolvida")
            : allowed(user.role, done ? "reopen" : "review");
      const attr = `data-kind="${kind}" data-key="${esc(r.id)}"`;
      return [
        esc(r.prefix),
        stamp(r.date),
        `${esc(label)}${repeat ? " · Recorrente" : ""}<small>${esc(description)}</small>`,
        `<label><input type="checkbox" ${attr} aria-label="${done ? "Resolvido" : "Resolver"} · ${esc(r.prefix)} · ${esc(r.id)}" ${done ? "checked" : ""} ${permitted ? "" : "disabled"}><span>${esc(r.status)}</span></label>`,
        `<button ${attr}>Abrir</button>`,
      ];
    }),
  );
}
