import { dailyAction, pdfButton, selectDay } from "./daily.js";
import { skeleton } from "./loading.js";
import { excelReport } from "./excel.js";
import { gridIssue } from "./components.js";
import { describe, summarize } from "./summary.js";
import {
  queuePanel,
  queueRows,
  queueDetail,
  pendingCount,
} from "./curation.js";
import { listTools } from "./components.js";
import { preferences, readAlerts, saveAlerts } from "./preferences.js";
import { activities, activityPanel, activityRows } from "./activity.js";
import { activeTasks, taskDetail } from "./tasks.js";
import "./style.css";
import { states, recurring, allowed, csv } from "../../packages/core/index.js";
import { request } from "./service.js";
import { dashboard } from "./dashboard.js";
import {
  icon,
  icons,
  esc,
  input,
  select,
  table,
  stamp,
  badge,
  details,
  timeline,
  day,
  daysAgo,
} from "./components.js";
const $ = (q) => document.querySelector(q),
  main = $("main"),
  dialog = $("dialog");
const pages = [
  "Visão geral",
  "Viaturas",
  "Checklists",
  "Defeitos",
  "Relatórios",
  "Configurações",
];
const symbols = [
  "layout-dashboard",
  "car-front",
  "clipboard-check",
  "triangle-alert",
  "chart-column",
  "settings",
];
let goal = null;
let db,
  user,
  page = 0,
  period = 7,
  filters = {},
  timer;
if (
  PRIVATE &&
  SHEETS &&
  Number.isInteger(history.state?.page) &&
  history.state.page >= 0 &&
  history.state.page <= 7
)
  page = history.state.page;
const groups = { 0: "Painel", 1: "Operação", 4: "Administração" };
const pending = () => db.checks.filter((r) => r.status === "Pendente");
let alerts = readAlerts();
function bell() {
  if (SHEETS)
    return `<button id="bell" aria-label="Pendências em aberto" data-go="6" data-status="Em aberto">${icon("bell")}${pendingCount(db) ? `<sup>${pendingCount(db)}</sup>` : ""}</button>`;
  const count = activities(db).filter(
    (a) => !a.done && alerts.includes(a.kind),
  ).length;
  return `<button id="bell" aria-label="Notificações" data-go="${alerts.length ? 3 : 5}" data-alerts="yes" title="${alerts.length ? "Atividades em aberto" : "Ativar notificações"}">${icon("bell")}${count ? `<sup>${count}</sup>` : ""}</button>`;
}
function shell() {
  $("header").innerHTML =
    `<div class="rail-head"><div class="brand"><b>24ª CICOM</b><small>Polícia Militar do Amazonas</small></div><button aria-label="Menu" id="menu">${icon("menu")}</button></div><div class="system">Monitoramento da frota</div><div class="mode">${PRIVATE ? (SHEETS ? "" : "DADOS FICTÍCIOS") : DEMO ? "DEMONSTRAÇÃO — DADOS FICTÍCIOS" : SHEETS ? "CONSULTA LOCAL" : "PRODUÇÃO"}</div>${user ? `${bell()}<button id="profile" aria-label="Menu do usuário">${icon("user-round")}<span>${esc(user.name)}</span>${icon("chevron-down")}</button>` : ""}`;
  $("aside").innerHTML =
    `<nav>${pages.map((p, i) => `${groups[i] ? `<div class="group">${groups[i]}</div>` : ""}<button title="${p}" data-go="${i}" ${page === i || (page === 6 && i === 3) ? 'aria-current="page"' : ""}>${icon(symbols[i])}<span>${p}</span>${i === 3 && db ? `<b>${SHEETS ? pendingCount(db) : pending().length + activeTasks(db).length}</b>` : ""}</button>`).join("")}${db?.accessRequests ? `<button title="Usuários" data-go="7" ${page === 7 ? 'aria-current="page"' : ""}>${icon("users")}<span>Usuários</span>${db.accessRequests.length ? `<b>${db.accessRequests.length}</b>` : ""}</button>` : ""}</nav><footer>${icon("radio")}<span>${db ? (DEMO ? "Modo local" : "Conectado") : loading ? "Carregando…" : "Sem conexão"}<small>Horário de Manaus</small></span></footer>`;
  icons();
}
function navigate(i, f = {}) {
  page = i;
  if (PRIVATE && SHEETS) history.replaceState({ page }, "");
  filters = f;
  dialog.close();
  document.body.classList.remove("open");
  if (loading) showLoading();
  else {
    render();
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      main.animate([{ opacity: 0.78 }, { opacity: 1 }], {
        duration: 160,
        easing: "ease-out",
      });
  }
  main.focus();
  window.scrollTo(0, 0);
}
const rows = () =>
  [[], db.vehicles, db.checks, db.faults, db.faults, db.log][page];
const unique = (a) => [...new Set(a)].sort();
const fullStamp = (date) =>
  new Date(date).toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Manaus",
  });
const serviceDate = (value) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value.split("-").reverse().join("/")
    : value;
function refreshActivity() {
  filters.q = $("#activity-search").value;
  if (page === 6) {
    filters.status = $(".activity select").value;
    $("#results").innerHTML = queueRows(db, filters);
    return;
  }
  filters.category = $(".activity select").value;
  $("#results").innerHTML = activityRows(db, user, filters);
}
function list() {
  const data = rows(),
    checks = page === 2,
    report = page === 4;
  const options = (key) => unique(data.map((r) => r[key]));
  const action = report
    ? '<button type="button" id="export">Exportar CSV</button><select id="format-print" aria-label="Modelo para Excel e impressão"><option value="summary">Sintético</option><option value="full">Analítico</option></select><button type="button" id="excel">Baixar Excel</button><button type="button" class="primary" id="print">Imprimir relatório</button>'
    : checks && !SHEETS
      ? '<button type="button" class="primary" id="pending-only">Ver pendentes</button>'
      : allowed(user.role, "vehicle")
        ? '<button type="button" class="primary" id="add">Nova viatura</button>'
        : "";
  return `<section><form id="filters">
 ${listTools({ action, placeholder: report ? "Pesquisar defeitos" : checks ? "Pesquisar checklists" : "Pesquisar viaturas", name: report ? "category" : "status", options: report ? options("category") : checks && !SHEETS ? ["Pendente", "Conferido"] : options("status"), value: filters.status, lastCheck: SHEETS && page === 1, extras: true })}
 <div id="advanced" hidden>
 ${select("prefix", "Viatura", options("prefix"))}
 ${report ? select("status", "Situação", options("status")) + select("repeat", "Recorrente", ["sim"], filters.repeat) : ""}
 ${checks ? select("issue", "Possível defeito", ["Com relato", "Sem relato"]) + select("shift", "Turno", unique(data.map((r) => r.shift || "Não informado"))) : ""}
 ${input("start", checks ? "Envio de" : SHEETS && page === 1 ? "Último envio de" : "De", filters.start, "date")}${input("end", "Até", filters.end, "date")}
 ${report ? '<div class="tools"><button type="button" data-days="1">Hoje</button><button type="button" data-days="7">7 dias</button><button type="button" data-days="30">30 dias</button><button type="button" data-days="week">Esta semana</button><button type="button" data-days="month">Este mês</button></div>' : ""}
 <button type="button" data-go="${page}">Limpar filtros</button></div></form><div id="results"></div></section>`;
}
function printCriteria(f, records) {
  const format = (value) => value.split("-").reverse().join("/");
  const criteria = [
    f.start && "De " + format(f.start),
    f.end && "Até " + format(f.end),
    f.prefix && "Viatura " + f.prefix,
    f.category && "Categoria " + f.category,
    f.status && f.status !== "Defeito relatado" && "Situação " + f.status,
    f.repeat && "Somente recorrentes",
    f.q.trim() && "Busca “" + f.q.trim() + "”",
  ].filter(Boolean);
  const vehicles = new Set(records.map((r) => r.prefix)).size;
  const status = records[0]?.status;
  const uniform = status && records.every((r) => r.status === status);
  if (uniform && !f.status && status !== "Defeito relatado")
    criteria.push(status);
  const environment = PRIVATE
    ? SHEETS
      ? ""
      : "Dados fictícios"
    : DEMO
      ? "Demonstração · Dados fictícios"
      : "Monitoramento da frota";
  return `<div class="report-head${uniform ? " single-status" : ""}">
    <div class="report-brand"><strong>24ª CICOM</strong> Polícia Militar do Amazonas <span>${environment}</span></div>
    <div class="report-title">Relatório de defeitos<small>Emissão · Manaus<time>${fullStamp(Date.now())}</time></small></div>
    <div class="report-counts"><span><b>${records.length}</b> ${records.length === 1 ? "registro" : "registros"} · <b>${vehicles}</b> ${vehicles === 1 ? "viatura" : "viaturas"}</span>
    <span class="print-criteria">${esc(criteria.join(" · "))}</span></div>
  </div>`;
}
function analyticalMarkup(records, head) {
  const repeated = repeatSet();
  const uniform = head.classList.contains("single-status");
  const context = [
    head.querySelector(".report-brand span").textContent,
    head.querySelector(".print-criteria").textContent,
    head.querySelector(".report-counts span").textContent,
  ]
    .filter(Boolean)
    .join(" · ");
  const rows = records.map((r) => {
    const { items, note } = describe(r.issue);
    const [date, time] = fullStamp(r.date).split(", ");
    return `<tr>
 <td><strong>${esc(r.prefix)}</strong><small>${esc(r.checkId || r.id)}</small></td>
 <td>${date}<small>${time || ""}</small></td>
 <td><strong>${esc(r.category)}</strong>${items ? `<small>${esc(items)}</small>` : ""}</td>
 <td>${note ? esc(note) : "<em>Sem observação adicional</em>"}${!uniform ? `<small>${esc(r.status)}</small>` : ""}${repeated.has(r) ? "<small>Recorrente</small>" : ""}</td>
 </tr>`;
  });
  return `<div class="print-summary analytical"><table><colgroup><col><col><col><col></colgroup>
 <thead><tr><th colspan="4"><div class="p4-title">Relatório Analítico P4</div><small>${esc(context)}</small></th></tr>
 <tr><th>Viatura<small>Referência</small></th><th>Data<small>Hora de Manaus</small></th><th>Categoria e componentes</th><th>Observação</th></tr></thead>
 <tbody>${rows.join("")}</tbody></table></div>`;
}
function summaryMarkup(records, head) {
  const { start, end } = $("#filters").elements;
  const weekly = end.valueAsNumber - start.valueAsNumber === 6 * 86400000;
  const title = weekly ? "Relatório Semanal P4" : "Relatório P4";
  const rows = [];
  for (const [prefix, group] of summarize(records)) {
    for (const r of group.values()) {
      const [date, time] = fullStamp(r.date).split(", ");
      const count = r.count > 1 ? `<small>${r.count} registros</small>` : "";
      const status = head.classList.contains("single-status")
        ? ""
        : `<small>${esc(r.status)}</small>`;
      rows.push(`<tr>
      <td><strong>${esc(prefix)}</strong><small>${esc(r.category)}</small></td>
      <td>${esc(r.items || "Relato")} ${count}${status}</td>
      <td>${esc(r.note || "—")}</td>
      <td>${date}<small>${time || ""}</small></td></tr>`);
    }
  }
  const context = [
    head.querySelector(".report-brand span").textContent,
    head.querySelector(".print-criteria").textContent,
  ]
    .filter(Boolean)
    .join(" · ");
  return `<div class="print-summary"><table><colgroup><col><col><col><col></colgroup>
    <thead><tr><th colspan="4"><div class="p4-title">${title}</div>${context ? `<small>${esc(context)}</small>` : ""}</th></tr>
    <tr><th>Categoria</th><th>Ocorrência</th><th>Descrição</th><th>Data<small>Último relato</small></th></tr></thead>
    <tbody>${rows.join("")}</tbody></table></div>`;
}
function clearSummary() {
  $(".print-summary")?.remove();
  document.documentElement.style.removeProperty("--p4-issued");
}
window.addEventListener("afterprint", clearSummary);
window.addEventListener("beforeprint", () => {
  clearSummary();
  const head = $(".report-head");
  if (!head) return;
  head.querySelector("time").textContent = fullStamp(Date.now());
  if (reportRows.length) {
    document.documentElement.style.setProperty(
      "--p4-issued",
      JSON.stringify(head.querySelector("time").textContent),
    );
    const markup =
      $("#format-print").value === "full" ? analyticalMarkup : summaryMarkup;
    head.insertAdjacentHTML("afterend", markup(reportRows, head));
  }
});
let reportRows = [];
const repeatSet = () => new Set(recurring(db.faults));
async function downloadExcel(button) {
  const full = $("#format-print").value === "full";
  button.disabled = true;
  try {
    const blob = await excelReport(reportRows, full, repeatSet());
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `P4-${full ? "analitico" : "sintetico"}-${day(new Date().toISOString())}.xlsx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  } catch {
    clearTimeout(timer);
    $("#toast").textContent =
      "Não foi possível gerar a planilha. Tente novamente.";
    timer = setTimeout(() => ($("#toast").textContent = ""), 5000);
  } finally {
    button.disabled = false;
  }
}
function exportReport(records, repeat) {
  const header = [
    "Registro",
    "Viatura",
    "Data (Manaus)",
    "Categoria",
    "Problema",
    "Situação",
    "Recorrente",
    "Providência",
    "Atualizado em",
  ];
  const body = records.map((r) => [
    r.id,
    r.prefix,
    fullStamp(r.date),
    r.category,
    r.issue,
    r.status,
    repeat.has(r) ? "Sim" : "Não",
    r.note,
    r.updated ? fullStamp(r.updated) : "",
  ]);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\ufeff" + csv([header, ...body])], {
      type: "text/csv;charset=utf-8",
    }),
  );
  link.download = "defeitos-" + day(new Date().toISOString()) + ".csv";
  link.click();
  URL.revokeObjectURL(link.href);
}
function results() {
  const f = Object.fromEntries(new FormData($("#filters"))),
    repeat = new Set(recurring(db.faults));
  const count = Array.from(
    $("#advanced").querySelectorAll("input,select"),
  ).filter((el) => el.value).length;
  $("#more span").textContent = count || "";
  if (page === 2 && !SHEETS)
    $("#pending-only").textContent =
      f.status === "Pendente" ? "Ver todos" : "Ver pendentes";
  const invalid = Boolean(f.start && f.end && f.start > f.end);
  if ($("#print"))
    $("#print").disabled =
      $("#export").disabled =
      $("#excel").disabled =
        invalid;
  if (invalid) {
    $("#results").innerHTML =
      '<p role="alert">A data inicial deve ser anterior ou igual à data final.</p>';
    return;
  }
  const filtered = rows().filter(
    (r) =>
      (!f.repeat || repeat.has(r)) &&
      (!f.issue || Boolean(r.issue) === (f.issue === "Com relato")) &&
      (!f.shift || f.shift === (r.shift || "Não informado")) &&
      ["prefix", "status", "category"].every((k) => !f[k] || f[k] === r[k]) &&
      (!f.start || day(r.date) >= f.start) &&
      (!f.end || day(r.date) <= f.end) &&
      JSON.stringify([
        ...Object.values(r),
        page === 2 ? db.officers?.[r.id] : "",
      ])
        .toLowerCase()
        .includes(f.q.trim().toLowerCase()),
  );
  if (page === 4) {
    reportRows = filtered;
    $("#excel").disabled = !filtered.length;
  }
  const vehicle = page === 1,
    check = page === 2;
  if (check) filtered.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const fleet = vehicle && SHEETS;
  const confirmed = new Map();
  if (fleet)
    for (const item of db.curation || [])
      if (item.status === "Confirmada")
        confirmed.set(item.prefix, (confirmed.get(item.prefix) || 0) + 1);
  $("#results").innerHTML =
    (page === 4 ? printCriteria(f, filtered) : "") +
    (check
      ? `<div class="review-summary"><span><b>${filtered.length}</b> checklists</span>${SHEETS ? "" : `<span><b>${filtered.filter((r) => r.status === "Pendente").length}</b> aguardando conferência</span>`}<span><b>${filtered.filter((r) => r.issue).length}</b> com relato de defeito</span></div>`
      : `<p>${filtered.length} registro(s) ${page === 4 ? " · " + unique(filtered.map((x) => x.prefix)).length + " viatura(s)" : ""}</p>`) +
    table(
      [
        "Viatura",
        ...(fleet
          ? [
              "Modelo",
              "Último envio",
              "Checklists",
              "Relatos",
              "Pendências confirmadas",
            ]
          : vehicle
            ? ["Identificação", "Modelo", "Observações"]
            : check
              ? [
                  "Envio",
                  db.officers ? "Policial" : "Motorista",
                  "Possível defeito",
                  "Serviço",
                  "Turno",
                ]
              : ["Registro", "Categoria", "Problema"]),
        fleet ? "Último checklist" : "Situação",
        "Detalhes",
        ...(check && db.officers ? ["PDF"] : []),
      ],
      filtered.map((r) => [
        esc(r.prefix),
        ...(fleet
          ? [
              esc(r.model) || "—",
              fullStamp(r.date),
              r.checkCount,
              r.reportCount,
              confirmed.get(r.prefix) || 0,
            ]
          : vehicle
            ? [
                esc(r.identification) || "—",
                esc(r.model) || "—",
                `<span class="grid-excerpt">${esc(r.notes) || "—"}</span>`,
              ]
            : check
              ? [
                  fullStamp(r.date),
                  esc(db.officers?.[r.id] || r.driver),
                  gridIssue(r.issue),
                  esc(serviceDate(r.service)) || "—",
                  `<span class="grid-shift">${esc(r.shift) || "—"}</span>`,
                ]
              : [
                  fullStamp(r.date),
                  esc(r.category),
                  `<span class="screen-issue">${gridIssue(r.issue)}${repeat.has(r) ? '<span class="grid-topic">Recorrente</span>' : ""}</span><span class="print-issue">${esc(r.issue)}${repeat.has(r) ? " · Recorrente" : ""}</span>`,
                ]),
        badge(r.status),
        `<button data-id="${esc(r.id)}">Abrir</button>`,
        ...(check && db.officers ? [pdfButton(r)] : []),
      ]),
    );
}
const roleLabels = {
  owner: "Responsável",
  admin: "Administrador",
  user: "Usuário",
};
function accessPanel() {
  if (!db.accessRequests) return "";
  return `<section class="access-review"><h2>Solicitações de acesso (${db.accessRequests.length})</h2>
 ${db.accessRequests.map((r) => `<div><span>${esc(r.email)}<small>Confirmado em ${fullStamp(r.date)}</small></span><button data-access="deny" data-target="${esc(r.id)}">Recusar</button><button class="primary" data-access="approve" data-target="${esc(r.id)}">Aprovar</button></div>`).join("") || '<p class="empty">Nenhuma solicitação pendente.</p>'}</section>
 <section class="access-review"><h2>Usuários autorizados (${db.members?.length || 0})</h2>
 ${(db.members || [])
   .map((r) => {
     const admin = r.role === "admin";
     return `<div><span>${esc(r.email)}<small>Acesso desde ${fullStamp(r.date)}</small></span><strong>${roleLabels[r.role]}</strong>${db.owner && r.role !== "owner" ? `<button class="role-action" data-access="${admin ? "demote" : "promote"}" data-target="${esc(r.id)}">${admin ? "Remover função de administrador" : "Tornar administrador"}</button>` : ""}</div>`;
   })
   .join("")}</section>`;
}
function render() {
  if (page === 7 && !db.accessRequests) page = 0;
  shell();
  main.innerHTML =
    `<div class="heading"><h1>${page === 7 ? "Usuários" : page === 6 ? "Pendências" : pages[page]}</h1>${page === 0 || page === 6 || page === 7 ? `<span>${icon("calendar-days")}${new Date().toLocaleDateString("pt-BR", { dateStyle: "long", timeZone: "America/Manaus" })}</span><button id="reload" aria-label="Atualizar">${icon("refresh-cw")}</button>` : ""}</div>` +
    (page === 7
      ? accessPanel()
      : page === 6
        ? queuePanel(db, filters)
        : page === 0
          ? dashboard(db, period, goal)
          : page === 5
            ? `<section class="settings"><h2>Ambiente</h2>${details([
                ["Unidade", "24ª CICOM • PMAM"],
                PRIVATE
                  ? [
                      "Acesso",
                      SHEETS
                        ? db.canCurate
                          ? "Consulta e curadoria"
                          : "Somente leitura"
                        : "Frota",
                    ]
                  : ["Perfil ativo", user.role],

                [
                  "Google Workspace",
                  DEMO || (PRIVATE && !SHEETS)
                    ? "Sem integração ativa"
                    : SHEETS
                      ? "Sheets · Somente leitura"
                      : "Google Sheets · Base institucional",
                ],
                ["E-mails", "Desativados"],
                [
                  "Dados",
                  PRIVATE
                    ? SHEETS
                      ? "Planilha vinculada"
                      : "Fictícios · Supabase"
                    : DEMO
                      ? "Somente neste navegador"
                      : "Institucional",
                ],
              ])}<!--LOCAL_DOWNLOAD--></section>${PRIVATE ? "" : preferences(alerts, user.role)}<section><h2>Histórico de auditoria</h2>${timeline(db.log)}</section>`
            : page === 3
              ? activityPanel(db, filters)
              : list());
  if (page === 3 || page === 6) refreshActivity();
  if ($("#filters")) results();
  icons();
}
dialog.addEventListener("close", () => {
  if (!dialog.open) dialog.replaceChildren();
});
function modal(title, content) {
  dialog.innerHTML = `<h2 id="title">${esc(title)}<button aria-label="Fechar" id="close">${icon("x")}</button></h2><div class="body">${content}<p role="alert"></p></div>`;
  icons();
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
const save = (action, id, fields, text) =>
  `<form id="save" data-action="${action}" data-id="${esc(id)}">${fields}<button class="primary">${text}</button></form>`;
function vehicleForm(v) {
  const editing = Boolean(v);
  modal(
    editing ? "Editar · " + v.prefix : "Nova viatura",
    save(
      editing ? "editVehicle" : "vehicle",
      v?.id ?? "",
      (editing
        ? `<input type="hidden" name="version" value="${esc(v.version ?? 0)}">`
        : input("prefix", "Prefixo", "", "text", true)) +
        input("identification", "Identificação interna", v?.identification) +
        input("model", "Modelo", v?.model) +
        input("notes", "Observações", v?.notes) +
        (editing
          ? "<p>O prefixo e a situação operacional serão preservados.</p>"
          : "<p>Situação inicial em operação. Use somente dados fictícios na demonstração.</p>"),
      editing ? "Confirmar alterações" : "Confirmar cadastro",
    ) + (editing ? `<button data-return="${esc(v.id)}">Cancelar</button>` : ""),
  );
  $("#save input:not([type=hidden])").focus();
}
function detail(r, type, back, serviceId) {
  const events = db.log.filter((e) =>
    type === 1
      ? e.prefix === r.prefix
      : e.id === r.id &&
        e.prefix === r.prefix &&
        (type === 2
          ? ["review", "reopen"].includes(e.action) || e.status === "Conferido"
          : !["review", "reopen"].includes(e.action) &&
            e.status !== "Conferido"),
  );
  const fleet = SHEETS && type === 1;
  let html = fleet
    ? details([
        ["Modelo pelo prefixo", r.model || "—"],
        ["Último checklist", fullStamp(r.date) + " · " + r.status],
        ["Checklists", r.checkCount],
        ["Relatos de defeito", r.reportCount],
        ["Situação operacional", "Não informada na origem"],
      ])
    : badge(r.status) + details([["Registro", fullStamp(r.date)]]);
  if (type === 1) {
    if (fleet) {
      const service = db.checks.find((c) =>
        serviceId ? c.id === serviceId : c.prefix === r.prefix,
      );
      if (service && db.officers)
        html += pdfButton(service, "PDF do serviço · " + stamp(service.date));
      const cases = (db.curation || []).filter(
        (c) => c.prefix === r.prefix && c.status === "Confirmada",
      );
      html += `<h3>Pendências confirmadas (${cases.length})</h3>`;
      if (cases.length)
        html += table(
          ["Categoria", "Descrição", "Detalhes"],
          cases.map((c) => [
            esc(c.category),
            gridIssue(c.description),
            `<button data-case="${esc(c.id)}">Abrir</button>`,
          ]),
        );
    } else
      html += details([
        ["Identificação", r.identification],
        ["Modelo", r.model],
        ["Observações", r.notes],
      ]);
    if (allowed(user.role, "editVehicle"))
      html += `<button class="primary" data-edit="${esc(r.id)}">Editar cadastro</button>`;
    for (const [label, data] of [
      ["Checklists", db.checks],
      [fleet ? "Relatos de defeito" : "Defeitos e manutenção", db.faults],
    ])
      html +=
        `<h3>${label}</h3>` +
        table(
          ["Data", "Registro", "Situação", "Detalhes"],
          data
            .filter((c) => c.prefix === r.prefix)
            .map((c) => [
              stamp(c.date),
              gridIssue(c.issue || c.driver),
              badge(c.status),
              `<button data-record="${esc(c.id)}" data-kind="${data === db.checks ? 2 : 5}" data-parent="${esc(r.id)}">Abrir</button>`,
            ]),
        );
  } else if (type === 2) {
    html +=
      details([
        ["Checklist", r.id],
        [
          db.officers ? "Policial" : "Motorista",
          db.officers?.[r.id] || r.driver,
        ],
        ["Serviço", serviceDate(r.service)],
        ["Turno", r.shift],
        ["Origem", r.source],
        ["Possível defeito", r.issue],
      ]) +
      `<h3>${icon("clipboard-check")} ${db.officers ? "Respostas do formulário" : SHEETS ? "Respostas originais restritas" : "Respostas originais"}</h3>` +
      (db.officers
        ? pdfButton(r, "Visualizar e imprimir PDF")
        : details(
            Object.entries(r.original).map(([key, value]) => [
              key,
              value && typeof value === "object"
                ? JSON.stringify(value)
                : value,
            ]),
          )) +
      (SHEETS
        ? ""
        : `<h3>${icon("check-circle-2")} Conferência administrativa</h3>`);
    if (r.review)
      html += details([
        ["Responsável", r.review.by],
        ["Conferido em", fullStamp(r.review.date)],
        ["Observação", r.review.note],
      ]);
    else if (r.status === "Conferido")
      html += "<p>Responsável e horário não informados na origem.</p>";
    if (r.issue)
      html +=
        '<p class="notice">O relato segue para avaliação em Defeitos. A conferência mantém a situação da viatura.</p>';
    if (r.status === "Conferido" && allowed(user.role, "reopen"))
      html +=
        "<details><summary>Reabrir conferência</summary>" +
        save(
          "reopen",
          r.id,
          input("note", "Motivo da reabertura", "", "text", true),
          "Confirmar reabertura",
        ) +
        "</details>";
    if (r.status === "Pendente" && allowed(user.role, "review"))
      html += save(
        "review",
        r.id,
        input("note", "Observação administrativa (opcional)"),
        "Confirmar conferência",
      );
  } else {
    html += details([
      ["Descrição original", r.issue],
      ["Categoria", r.category],
      ["Última providência", r.note],
      ["Responsável", r.by],
    ]);
    if (r.status !== "Liberada" && allowed(user.role, "update", r.status))
      html += save(
        "update",
        r.id,
        input("category", "Categoria", r.category, "text", true) +
          select(
            "status",
            "Situação",
            states.filter((s) => allowed(user.role, "update", s)),
            r.status,
            false,
          ) +
          input("note", "Avaliação e providências", "", "text", true),
        "Confirmar alteração",
      );
  }
  if (back)
    html =
      `<button data-return="${esc(back)}">← Voltar à viatura</button>` + html;
  modal(
    r.prefix,
    html +
      `<h3>${icon("history")} Histórico de alterações</h3>` +
      timeline(events),
  );
}
let loading = false;
function showLoading() {
  shell();
  const title =
    page === 7 ? "Usuários" : page === 6 ? "Pendências" : pages[page];
  main.setAttribute("aria-busy", "true");
  $("#load-status").textContent = "Carregando " + title;
  main.innerHTML = skeleton(page, title);
}
async function load() {
  if (loading) return;
  loading = true;
  db = user = null;
  showLoading();
  try {
    ({ data: db, user } = await request());
    render();
  } catch {
    loading = false;
    db = user = null;
    shell();
    main.innerHTML =
      '<p role="alert">Não foi possível carregar os dados. Verifique o acesso e a configuração.</p><button id="reload">Tentar novamente</button>';
  } finally {
    loading = false;
    main.removeAttribute("aria-busy");
    $("#load-status").textContent = "";
  }
}
function openActivity({ kind, key }, resolve = false) {
  if (kind === "task") {
    const t = db.tasks.find((t) => t.id === key);
    modal(key, taskDetail(t, db, user));
    if (resolve && t.status !== "Resolvida")
      $("#save [name=status]").value = "Resolvida";
  } else if (kind === "check") {
    const row = db.checks.find((c) => c.id === key);
    detail(row, 2);
    if (resolve && row.review) $("dialog details").open = true;
  } else {
    const row = db.faults.find((f) => f.id === key);
    detail(row, 5);
    if (resolve) {
      $("#save [name=status]").value = "Liberada";
      $("#save button").textContent = "Confirmar liberação";
      $("#save").insertAdjacentHTML(
        "beforebegin",
        '<p class="notice">A liberação encerra este registro. Outras restrições ativas permanecem válidas.</p>',
      );
    }
  }
}
document.addEventListener("click", (e) => {
  if (e.target.matches(".activity input[type=checkbox]")) {
    e.preventDefault();
    openActivity(e.target.dataset, true);
    return;
  }

  const b = e.target.closest("button");
  if (!b) return;
  const { go, status, start, end, repeat, id, fault, days } = b.dataset;
  if (b.id === "menu")
    document.body.classList.toggle(
      matchMedia("(max-width: 960px)").matches ? "open" : "compact",
    );
  if (b.id === "reload") return load();
  if (!db) {
    if (loading && go !== undefined && b.closest("nav")) navigate(Number(go));
    return;
  }
  if (SHEETS && dailyAction(b, db, render, detail) !== false) return;
  if (
    SHEETS &&
    db.accessRequests &&
    (b.dataset.access || b.dataset.acceptAccess)
  ) {
    const decision = b.dataset.access || b.dataset.acceptAccess;
    const roleChange = decision === "promote" || decision === "demote";
    if (roleChange && !db.owner) return;
    const item = (roleChange ? db.members : db.accessRequests)?.find(
      (r) => r.id === b.dataset.target,
    );
    if (!item || item.role === "owner") return;
    const [title, message, done] = {
      approve: [
        "Aprovar acesso",
        "Poderá acessar os dados da frota.",
        "Acesso aprovado",
      ],
      deny: [
        "Recusar acesso",
        "Continuará sem acesso à frota.",
        "Acesso recusado",
      ],
      promote: [
        "Tornar administrador",
        "Poderá aprovar e recusar novos cadastros. Só o responsável pode nomear administradores.",
        "Administrador nomeado",
      ],
      demote: [
        "Remover função de administrador",
        "Continuará com acesso à frota e perderá a permissão de analisar cadastros.",
        "Função de administrador removida",
      ],
    }[decision];
    if (b.dataset.access) {
      modal(
        title,
        `<p><strong>${esc(item.email)}</strong></p><p>${message}</p><button class="primary" data-accept-access="${decision}" data-target="${esc(item.id)}">Confirmar</button>`,
      );
      return;
    }
    b.disabled = true;
    request({ action: "access", id: item.id, email: item.email, decision })
      .then(({ pending, members, owner }) => {
        if (!db || !Array.isArray(pending)) return;
        db.accessRequests = pending;
        db.members = members;
        db.owner = owner === true;
        if (dialog.contains(b)) dialog.close();
        render();
        clearTimeout(timer);
        $("#toast").textContent = done;
        timer = setTimeout(() => ($("#toast").textContent = ""), 3500);
      })
      .catch(() => {
        b.disabled = false;
        ($("dialog [role=alert]") || $("#toast")).textContent =
          "Não foi possível confirmar a decisão. Atualize a página e confira a fila.";
      });
    return;
  }
  if (SHEETS && b.dataset.case) {
    const item = db.curation.find((r) => r.id === b.dataset.case);
    if (item)
      modal(
        item.prefix,
        (page === 1
          ? `<button data-return="${esc(item.prefix)}">← Voltar à viatura</button>`
          : "") + queueDetail(item, db.canCurate),
      );
    return;
  }
  if (SHEETS && b.dataset.decide) {
    const item = db.curation.find((r) => r.id === b.dataset.item);
    if (!item || !db.canCurate) return;
    const buttons = dialog.querySelectorAll("[data-decide]");
    buttons.forEach((el) => (el.disabled = true));
    request({
      action: "curate",
      id: item.id,
      signature: item.signature,
      version: item.version,
      decision: b.dataset.decide,
    })
      .then(({ data }) => {
        db = data;
        dialog.close();
        render();
        clearTimeout(timer);
        $("#toast").textContent = "Decisão registrada";
        timer = setTimeout(() => ($("#toast").textContent = ""), 3000);
      })
      .catch((err) => {
        const target = $("dialog [role=alert]") || $("#toast");
        target.textContent = err.message;
        buttons.forEach((el) => (el.disabled = false));
      });
    return;
  }
  if (b.dataset.key) openActivity(b.dataset);
  if (go !== undefined)
    navigate(+go, {
      status,
      start,
      end,
      repeat,
      maintenance: b.dataset.maintenance,
      alerts: b.dataset.alerts ? alerts : undefined,
    });
  if (b.id === "more") {
    const panel = $("#advanced");
    panel.hidden = !panel.hidden;
    b.setAttribute("aria-expanded", String(!panel.hidden));
  }
  if (b.id === "pending-only") {
    const field = $("#filters [name=status]");
    field.value = field.value === "Pendente" ? "" : "Pendente";
    results();
  }
  if (days) {
    const today = daysAgo(0);
    const date = new Date(today);
    const offset =
      days === "week"
        ? (date.getUTCDay() + 6) % 7
        : days === "month"
          ? date.getUTCDate() - 1
          : Number(days) - 1;
    date.setUTCDate(date.getUTCDate() - offset);
    $("#filters").elements.start.value = date.toISOString().slice(0, 10);
    $("#filters").elements.end.value = today;
    results();
  }
  if (DEMO && b.id === "goal") {
    modal(
      "Meta diária de checklists",
      `<form id="goal-form">
      <label>Checklists por dia<input type="number" name="target" min="1" max="9999" step="1" required value="${goal ?? ""}"></label>
      <p>Simulação válida até recarregar a página. A meta não gera pendências ou alertas.</p>
      <button class="primary">Aplicar meta</button>
      ${goal ? '<button type="button" id="average">Voltar à média diária</button>' : ""}
    </form>`,
    );
    $("#goal-form input").focus();
  }
  if (DEMO && b.id === "average") setGoal(null);
  if (b.id === "profile")
    modal(
      user.name,
      (PRIVATE
        ? '<button id="logout">Sair</button>'
        : details([["Perfil", user.role]])) +
        '<button data-go="5">Configurações</button>',
    );
  if (b.id === "close") dialog.close();
  if (b.id === "add") vehicleForm();
  if (b.dataset.edit)
    vehicleForm(db.vehicles.find((v) => v.id === b.dataset.edit));
  if (b.dataset.return)
    detail(
      db.vehicles.find((v) => v.id === b.dataset.return),
      1,
    );
  if (b.dataset.record) {
    const kind = Number(b.dataset.kind);
    detail(
      (kind === 2 ? db.checks : db.faults).find(
        (r) => r.id === b.dataset.record,
      ),
      kind,
      b.dataset.parent,
    );
  }
  if (b.id === "print") window.print();
  if (b.id === "excel") return downloadExcel(b);
  if (b.id === "export") exportReport(reportRows, repeatSet());
  if (fault)
    detail(
      db.faults.find((r) => r.id === fault),
      3,
    );

  if (id && !b.form)
    detail(
      rows().find((r) => r.id === id),
      page,
    );
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") document.body.classList.remove("open");
});
document.addEventListener("input", (e) => {
  if (e.target.matches("#activity-search,.activity select")) refreshActivity();
  if (e.target.form?.id === "filters") results();
});
document.addEventListener("change", (e) => {
  if (SHEETS && e.target.id === "fleet-day" && e.target.validity.valid) {
    selectDay(e.target.value);
    render();
    return;
  }
  if (DEMO && e.target.matches("#alerts input")) {
    const selected = Array.from(
      document.querySelectorAll("#alerts input:checked"),
      (el) => el.value,
    );
    try {
      saveAlerts(selected);
    } catch {
      e.target.checked = !e.target.checked;
      $("#alert-status").textContent =
        "Não foi possível salvar neste navegador.";
      return;
    }
    alerts = selected;
    $("#bell").outerHTML = bell();
    icons();
    $("#alert-status").textContent = alerts.length
      ? "Preferências salvas neste navegador."
      : "Avisos silenciados. Use o sino para voltar às preferências.";
  }
  if (e.target.id === "period") {
    period = +e.target.value;
    render();
    $("#period").focus();
  }
});
function setGoal(value) {
  goal = value;
  dialog.close();
  render();
  $("#goal").focus();
}
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  if (DEMO && form.id === "goal-form")
    return setGoal(form.elements.target.valueAsNumber);
  if (form.id !== "save") return;
  const btn = form.querySelector("button");
  btn.disabled = true;
  try {
    const { data } = await request({
      revision: db.revision,
      ...form.dataset,
      ...Object.fromEntries(new FormData(form)),
    });
    db = data;
    dialog.close();
    if (page === 3) {
      render();
    } else if (
      ["review", "reopen"].includes(form.dataset.action) &&
      page === 2
    ) {
      shell();

      results();
      ($("#results button") || $("#filters input")).focus();
    } else if (form.dataset.action === "editVehicle") {
      results();
      detail(
        db.vehicles.find((v) => v.id === form.dataset.id),
        1,
      );
    } else render();
    clearTimeout(timer);
    $("#toast").textContent = "Registro salvo com sucesso";
    timer = setTimeout(() => ($("#toast").textContent = ""), 3000);
  } catch (err) {
    $("dialog [role=alert]").textContent = err.message;
    btn.disabled = false;
  }
});
load();

if (SHEETS)
  setInterval(() => {
    if (
      (page === 0 || page === 6 || page === 7) &&
      !document.querySelector("dialog[open]") &&
      !document.hidden
    )
      load();
  }, 300000);
