export { checklist73 } from "./checklist.js";
export const roles = ["Administrador", "Operador", "Consulta"];
export const states = [
  "Defeito relatado",
  "Defeito confirmado",
  "Em avaliação",
  "Em manutenção",
  "Aguardando peça",
  "Liberada",
  "Indisponível",
];
export const fleet = ["Em operação", "Em manutenção", "Indisponível"];
export const taskStates = ["Aberta", "Em andamento", "Resolvida"];
export function allowed(role, action, status) {
  if (role === "Frota")
    return (
      [
        "vehicle",
        "editVehicle",
        "review",
        "reopen",
        "update",
        "moveTask",
        "read",
      ].includes(action) &&
      (action !== "moveTask" || taskStates.includes(status)) &&
      (action !== "update" || states.includes(status))
    );
  if (action === "createTask") return roles.slice(0, 2).includes(role);
  if (action === "moveTask")
    return (
      taskStates.includes(status) &&
      (role === roles[0] || (role === roles[1] && status !== "Aberta"))
    );
  if (action === "editVehicle" || action === "reopen") return role === roles[0];
  if (action === "read") return roles.includes(role);
  if (action === "review") return roles.slice(0, 2).includes(role);
  if (action === "vehicle" || action === "update")
    return (
      role === roles[0] ||
      (role === roles[1] &&
        action === "update" &&
        states.slice(0, 3).includes(status))
    );
  return false;
}
export function sheetValue(value) {
  return /^[\s]*[=+@-]/.test(value) ? "'" + value : value;
}
export function csv(rows) {
  const cell = (v) => {
    const s = sheetValue(String(v ?? "").replace(/\r?\n/g, " "));
    return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return rows.map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
}
export function ingest(db, row) {
  if (!row.id || !row.date || !row.prefix) throw Error("Registro incompleto");
  if (db.checks.some((c) => c.id === row.id)) return false;
  db.checks.unshift({ ...JSON.parse(JSON.stringify(row)), status: "Pendente" });
  for (const report of row.reports ?? (row.issue ? [row] : []))
    db.faults.unshift({
      id: report.slot ? row.id + "-" + report.slot : row.id,
      checkId: row.id,
      date: row.date,
      prefix: row.prefix,
      category: report.category || "Sem categoria",
      issue: report.issue,
      status: states[0],
    });
  return true;
}
export function recurring(faults) {
  const seen = new Set();
  return [...faults]
    .reverse()
    .filter((f) => {
      const key = JSON.stringify([
        f.prefix,
        f.category,
        f.issue.trim().toLowerCase(),
      ]);
      if (seen.has(key)) return true;
      seen.add(key);
    })
    .reverse();
}
function field(s, required = true) {
  if (typeof s !== "string" || s.length > 500 || (required && !s.trim()))
    throw Error("Confira os campos obrigatórios.");
  return s.trim();
}
function vehicleFields(db, cmd, current) {
  const identification = field(cmd.identification ?? "", false);
  if (
    identification &&
    db.vehicles.some(
      (v) =>
        v !== current &&
        v.identification?.toUpperCase() === identification.toUpperCase(),
    )
  )
    throw Error("Identificação já cadastrada.");
  return {
    identification,
    model: field(cmd.model, false),
    notes: field(cmd.notes, false),
  };
}
export function change(db, cmd, user, date = new Date().toISOString()) {
  const { action, status, id } = cmd;
  if (!allowed(user.role, action, status)) throw Error("Acesso negado");
  let event = { date, user: user.name, id };
  if (action === "createTask") {
    const title = field(cmd.title),
      owner = field(cmd.owner),
      prefix = field(cmd.prefix);
    if (
      prefix !== "Sem vínculo" &&
      !db.vehicles.some((v) => v.prefix === prefix)
    )
      throw Error("Viatura inválida.");
    const tasks = (db.tasks ??= []);
    const taskId = "ADM-" + (tasks.length + 1);
    tasks.unshift({
      id: taskId,
      title,
      prefix,
      owner,
      date,
      creator: user.name,
      status: "Aberta",
      version: 0,
    });
    event = {
      date,
      user: user.name,
      taskId,
      prefix,
      status: taskId + " · Aberta",
      note: title + " · " + owner,
    };
  } else if (action === "moveTask") {
    const task = db.tasks?.find((t) => t.id === id);
    if (!task || cmd.version !== String(task.version))
      throw Error("Registro desatualizado. Atualize a página.");
    if ((task.status === "Resolvida") !== (status === "Aberta"))
      throw Error("Transição indisponível.");
    const note = field(cmd.note),
      owner = field(cmd.owner);
    event = {
      date,
      user: user.name,
      taskId: id,
      prefix: task.prefix,
      status: id + " · " + (status === "Aberta" ? "Reaberta" : status),
      note: note + " · " + owner,
      previous: task.status,
    };
    Object.assign(task, { note, owner, status, version: task.version + 1 });
  } else if (action === "vehicle") {
    const prefix = field(cmd.prefix).toUpperCase();
    if (
      !/^[A-Z0-9-]{2,20}$/.test(prefix) ||
      db.vehicles.some((v) => v.prefix === prefix)
    )
      throw Error("Prefixo inválido ou já cadastrado.");
    db.vehicles.unshift({
      prefix,
      id: prefix,
      date,
      ...vehicleFields(db, cmd),
      status: fleet[0],
    });
    Object.assign(event, { prefix, id: prefix, status: "Cadastro de viatura" });
  } else if (action === "editVehicle") {
    const vehicle = db.vehicles.find((v) => v.id === id);
    if (!vehicle) throw Error("Viatura não encontrada.");
    if (cmd.version !== String(vehicle.version ?? 0))
      throw Error(
        "Cadastro alterado em outra aba. Atualize a página antes de editar.",
      );
    const values = vehicleFields(db, cmd, vehicle);
    const labels = {
      identification: "Identificação",
      model: "Modelo",
      notes: "Observações",
    };
    const changes = Object.keys(values)
      .filter((k) => (vehicle[k] ?? "") !== values[k])
      .map((k) => ({
        label: labels[k],
        before: vehicle[k] ?? "",
        after: values[k],
      }));
    if (!changes.length) throw Error("Nenhuma alteração para salvar.");
    Object.assign(vehicle, values, { version: (vehicle.version ?? 0) + 1 });
    Object.assign(event, {
      prefix: vehicle.prefix,
      status: "Cadastro atualizado",
      changes,
    });
  } else if (action === "review" || action === "reopen") {
    const check = db.checks.find((c) => c.id === id);
    const reopening = action === "reopen";
    if (check?.status !== (reopening ? "Conferido" : "Pendente"))
      throw Error("Conferência indisponível. Atualize a lista.");
    const note = field(cmd.note ?? "", reopening);
    const previous = check.status;
    check.status = reopening ? "Pendente" : "Conferido";
    check.review = reopening ? null : { date, by: user.name, note };
    Object.assign(event, {
      action,
      previous,
      prefix: check.prefix,
      status: reopening ? "Conferência reaberta" : "Checklist conferido",
      note,
    });
  } else if (action === "update") {
    const fault = db.faults.find((f) => f.id === id);
    if (!fault || !states.includes(status) || fault.status === "Liberada")
      throw Error("Registro inválido ou encerrado");
    const vehicle = db.vehicles.find((v) => v.prefix === fault.prefix);
    const note = field(cmd.note),
      category = field(cmd.category);
    if (!vehicle) throw Error("Cadastre a viatura antes de avaliar.");
    if (user.role === roles[1] && states.indexOf(fault.status) > 2)
      throw Error("Avaliação restrita");
    const restricted = [states[3], states[4], states[6]];
    if (
      restricted.includes(fault.status) &&
      !restricted.includes(status) &&
      status !== "Liberada"
    )
      throw Error("Registre a liberação antes de encerrar uma restrição.");
    if (
      fault.status === "Indisponível" &&
      status !== "Liberada" &&
      status !== "Indisponível"
    )
      throw Error("A restrição exige liberação explícita.");
    const others = db.faults.filter(
      (f) =>
        f !== fault &&
        f.prefix === fault.prefix &&
        restricted.includes(f.status),
    );
    if (
      status === "Liberada" &&
      others.length &&
      !restricted.includes(fault.status)
    )
      throw Error("Há outra restrição ativa.");
    if (status === "Liberada")
      vehicle.status = others.some((f) => f.status === "Indisponível")
        ? fleet[2]
        : others.length
          ? fleet[1]
          : fleet[0];
    if ([states[3], states[4]].includes(status) && vehicle.status !== fleet[2])
      vehicle.status = fleet[1];
    if (status === "Indisponível") vehicle.status = fleet[2];
    Object.assign(event, {
      prefix: fault.prefix,
      status,
      note,
      previous: fault.status,
      category,
    });
    Object.assign(fault, {
      status,
      note,
      category,
      updated: date,
      by: user.name,
    });
  } else throw Error("Operação inválida");
  db.log.unshift(event);
  return db;
}
