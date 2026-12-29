import { gridSummary } from "./summary.js";
import {
  createIcons,
  Menu,
  LayoutDashboard,
  CarFront,
  ClipboardCheck,
  CalendarDays,
  Inbox,
  TriangleAlert,
  Wrench,
  ChartColumn,
  Settings,
  Bell,
  ChevronDown,
  ArrowUpRight,
  ArrowRight,
  CheckCircle2,
  CircleOff,
  Repeat2,
  Activity,
  Clock3,
  Plus,
  Search,
  SlidersHorizontal,
  X,
  UserRound,
  Users,
  RefreshCw,
  Radio,
  History,
  Truck,
  ChevronRight,
  ChevronLeft,
  FileDown,
} from "lucide";
export const icons = () =>
  createIcons({
    icons: {
      Menu,
      LayoutDashboard,
      CarFront,
      ClipboardCheck,
      CalendarDays,
      Inbox,
      TriangleAlert,
      Wrench,
      ChartColumn,
      Settings,
      Bell,
      ChevronDown,
      ArrowUpRight,
      ArrowRight,
      CheckCircle2,
      CircleOff,
      Repeat2,
      Activity,
      Clock3,
      Plus,
      Search,
      SlidersHorizontal,
      X,
      UserRound,
      Users,
      RefreshCw,
      Radio,
      History,
      Truck,
      ChevronRight,
      ChevronLeft,
      FileDown,
    },
  });
export const icon = (name) =>
  `<i data-lucide="${name}" aria-hidden="true"></i>`;
export const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export function gridIssue(issue) {
  const { category, text, extra } = gridSummary(issue);
  const more = extra
    ? ` · +${extra} ${extra === 1 ? "categoria" : "categorias"}`
    : "";
  return `${category ? `<span class="grid-topic">${esc(category)}${more}</span>` : ""}<span class="grid-excerpt">${esc(text)}</span>`;
}
export const stamp = (date) =>
  new Date(date).toLocaleString("pt-BR", {
    timeZone: "America/Manaus",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
export const day = (date) =>
  new Date(+new Date(date) - 14400000).toISOString().slice(0, 10);
export const daysAgo = (d) => day(Date.now() - 86400000 * d);
export const empty = '<p class="empty">Nenhum registro encontrado.</p>';
export const badge = (s) =>
  `<span class="badge ${["Resolvida", "Liberada", "Em operação", "Conferido"].includes(s) ? "success" : s === "Indisponível" ? "danger" : ["Aberta", "Em andamento", "Pendente", "Aguardando peça", "Em manutenção"].includes(s) ? "info" : ""}">${esc(s)}</span>`;
export const select = (name, label, options, value = "", all = true) =>
  `<label>${label}<select name="${name}">${all ? '<option value="">Todos</option>' : ""}${options.map((x) => `<option ${x === value ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>`;
export const input = (
  name,
  label,
  value = "",
  type = "text",
  required = false,
) =>
  `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" maxlength="500" ${required ? "required" : ""}></label>`;
export const table = (head, rows) =>
  rows.length
    ? `<div class="scroll"><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
    : empty;
export const details = (pairs) =>
  `<dl>${pairs.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v == null || v === "" ? "—" : v)}</dd>`).join("")}</dl>`;
export const timeline = (rows) =>
  rows
    .map(
      (r) =>
        `<article><div><strong>${esc(r.prefix)}</strong> · ${esc(r.status)}<small>${r.note ? esc(r.note) + " · " : ""}${esc(r.user)}</small>${(r.changes || []).map((c) => `<small>${esc(c.label)} · ${esc(c.before || "—")} → ${esc(c.after || "—")}</small>`).join("")}</div><time>${stamp(r.date)}</time></article>`,
    )
    .join("") || empty;

export function listTools({
  action = "",
  placeholder,
  query = "",
  name,
  options,
  value,
  extras = false,
  lastCheck = false,
}) {
  const category = name === "category";
  return `<div class="activity-tools">${action}
 <input type="search" name="q" ${extras ? "" : 'id="activity-search"'} aria-label="${placeholder}" placeholder="${placeholder}" value="${esc(query)}">
 <label><select name="${name}" aria-label="Filtrar por ${category ? "categoria" : lastCheck ? "último checklist" : "situação"}">
 <option value="">${category ? "Todas as categorias" : lastCheck ? "Último checklist" : "Todas as situações"}</option>
 ${options.map((x) => `<option ${x === value ? "selected" : ""}>${esc(x)}</option>`).join("")}
 </select></label>
 ${extras ? `<button id="more" type="button" aria-label="Mais filtros" title="Mais filtros" aria-expanded="false" aria-controls="advanced">${icon("sliders-horizontal")}<span></span></button>` : ""}
 </div>`;
}
