import { allowed, roles, states } from "../../packages/core/index.js";
import { esc } from "./components.js";

const labels = {
  check: "Checklists para conferir",
  task: "Pendências administrativas",
  fault: "Defeitos em aberto",
};
const key = "cicom:demo:alerts:v1";
export function readAlerts() {
  const defaults = ["check", "task"];
  if (!DEMO) return defaults;
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(saved))
      return Object.keys(labels).filter((k) => saved.includes(k));
  } catch {
    // O navegador pode bloquear o armazenamento local.
  }
  return defaults;
}
export function saveAlerts(selected) {
  localStorage.setItem(key, JSON.stringify(selected));
}
export function preferences(alerts, role) {
  const actions = [
    ["Consultar registros", "read"],
    ["Cadastrar viaturas", "vehicle"],
    ["Editar viaturas", "editVehicle"],
    ["Conferir checklists", "review"],
    ["Reabrir conferências", "reopen"],
    ["Criar pendências", "createTask"],
    ["Resolver pendências", "moveTask", "Resolvida"],
    ["Reabrir pendências", "moveTask", "Aberta"],
  ];
  return `<section class="preferences">
  ${
    DEMO
      ? `<h2>Notificações no sino</h2>
  <p>Escolha quais atividades em aberto aparecem no sino deste navegador. O menu Defeitos mantém a fila completa.</p>
  <div id="alerts">${Object.entries(labels)
    .map(
      ([kind, label]) =>
        `<label><input type="checkbox" value="${kind}" ${alerts.includes(kind) ? "checked" : ""}>${label}</label>`,
    )
    .join("")}</div>
  <p role="status" id="alert-status"></p>`
      : ""
  }
  <h2>Permissões por perfil</h2>
  ${roles
    .map((r) => {
      const names = actions
        .filter(([, action, status]) => allowed(r, action, status))
        .map(([name]) => name);
      const changes = states.filter((s) => allowed(r, "update", s));
      return `<details ${r === role ? "open" : ""}><summary>${esc(r)}${r === role ? " · Perfil ativo" : ""}</summary>
    <ul>${names.map((n) => `<li>${n}</li>`).join("")}</ul>
    ${changes.length ? `<p>Situações que pode registrar em Defeitos</p><ul>${changes.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` : ""}</details>`;
    })
    .join("")}</section>`;
}
