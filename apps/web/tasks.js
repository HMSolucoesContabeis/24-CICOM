import { allowed, taskStates } from "../../packages/core/index.js";
import {
  esc,
  select,
  input,
  table,
  badge,
  details,
  timeline,
  stamp,
} from "./components.js";

export const activeTasks = (db) =>
  (db.tasks || []).filter((t) => t.status !== "Resolvida");
export function taskPanel(db, user) {
  return `<section class="tasks"><h2>Pendências administrativas${allowed(user.role, "createTask") ? '<button id="new-task" class="primary">Nova pendência</button>' : ""}</h2>
<form id="task-filter">${input("query", "Pesquisar pendências", "", "search")}${select("state", "Situação", ["Ativas", ...taskStates], "Ativas")}<button type="reset">Limpar</button></form><div id="task-list"></div></section>`;
}
export function taskRows(db, form) {
  const { query, state } = Object.fromEntries(new FormData(form));
  const items = (state === "Ativas" ? activeTasks(db) : db.tasks || []).filter(
    (t) =>
      (!state || state === "Ativas" || state === t.status) &&
      [t.prefix, t.title, t.owner, t.note]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return table(
    ["Abertura", "Viatura", "Pendência", "Responsável", "Situação", "Detalhes"],
    items.map((t) => [
      stamp(t.date),
      esc(t.prefix),
      esc(t.title),
      esc(t.owner),
      badge(t.status),
      `<button data-task="${esc(t.id)}">Abrir</button>`,
    ]),
  );
}
export function newTask(db, user) {
  return `<form id="save" data-action="createTask">${input("title", "Descrição", "", "text", true)}${select("prefix", "Viatura", ["Sem vínculo", ...db.vehicles.map((v) => v.prefix)], "", false)}${input("owner", "Responsável", user.name, "text", true)}<button class="primary">Registrar pendência</button></form>`;
}
export function taskDetail(t, db, user) {
  const options = taskStates.filter(
    (s) =>
      allowed(user.role, "moveTask", s) &&
      (t.status === "Resolvida" ? s === "Aberta" : s !== "Aberta"),
  );
  return (
    badge(t.status) +
    details([
      ["Pendência", t.title],
      ["Viatura", t.prefix],
      ["Responsável", t.owner],
      ["Aberta por", t.creator],
      ["Abertura", stamp(t.date)],
    ]) +
    (options.length
      ? `<form id="save" data-action="moveTask" data-id="${esc(t.id)}"><input name="version" type="hidden" value="${t.version}">${select("status", "Nova situação", options, "", false)}${input("owner", "Responsável", t.owner, "text", true)}${input("note", "Providência ou justificativa", "", "text", true)}<button class="primary">${t.status === "Resolvida" ? "Confirmar reabertura" : "Confirmar atualização"}</button></form>`
      : "") +
    "<h3>Histórico</h3>" +
    timeline(db.log.filter((e) => e.taskId === t.id))
  );
}
