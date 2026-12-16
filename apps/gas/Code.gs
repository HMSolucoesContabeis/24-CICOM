function session_() {
  const email = Session.getActiveUser().getEmail().toLowerCase();
  const role =
    email &&
    PropertiesService.getScriptProperties().getProperty("role:" + email);
  if (!Core.allowed(role, "read")) throw Error("Acesso negado");
  return { name: email, role: role };
}
function doGet() {
  session_();
  return HtmlService.createHtmlOutputFromFile("Index")
    .setTitle("Frota | 24ª CICOM")
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
}
// Only doGet and api are callable by the web client.
function config_() {
  const props = PropertiesService.getScriptProperties();
  let cfg;
  try {
    cfg = JSON.parse(props.getProperty("integration"));
  } catch (_) {}
  if (
    !cfg ||
    typeof cfg.source !== "string" ||
    !cfg.source.trim() ||
    typeof cfg.store !== "string" ||
    !cfg.store.trim() ||
    cfg.source.trim() === cfg.store.trim() ||
    !Number.isInteger(cfg.gid) ||
    cfg.gid < 0
  )
    throw Error("Fonte institucional não configurada");
  return cfg;
}

function applyEvent_(db, event) {
  if (event.type === "import") {
    if (!Core.ingest(db, event.row))
      throw Error("Importação duplicada na base");
    db.log.unshift({
      date: event.date,
      user: event.user.name,
      id: event.row.id,
      prefix: event.row.prefix,
      status: "Checklist importado",
      note: event.row.source,
    });
  } else if (event.type === "change") {
    Core.change(db, event.cmd, event.user, event.date);
  } else throw Error("Evento desconhecido");
}

function transaction_(cfg, work, dryRun = false) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sheet = SpreadsheetApp.openById(cfg.store).getSheetByName("Eventos");
    if (!sheet || sheet.getLastColumn() !== 1 || sheet.getLastRow() < 1)
      throw Error("Base de eventos inválida");
    const cells = sheet.getRange(1, 1, sheet.getLastRow(), 1).getValues();
    if (cells[0][0] !== "CICOM-v1") throw Error("Base incompatível");
    const db = {
      checks: [],
      faults: [],
      vehicles: [],
      tasks: [],
      log: [],
      revision: cells.length - 1,
    };
    for (const [cell] of cells.slice(1)) {
      const event = JSON.parse(cell);
      if (event.source !== cfg.source || event.gid !== cfg.gid)
        throw Error("Origem incompatível com a base");
      applyEvent_(db, event);
    }
    const batch = [];
    function append(event) {
      const json = JSON.stringify({
        ...event,
        source: cfg.source,
        gid: cfg.gid,
      });
      if (json.length > 49000)
        throw Error("Evento excede o limite de armazenamento");
      applyEvent_(db, event);
      batch.push([json]);
      db.revision++;
    }
    const result = work(db, append);
    if (batch.length && !dryRun) {
      const extra = cells.length + batch.length - sheet.getMaxRows();
      if (extra > 0) sheet.insertRowsAfter(sheet.getMaxRows(), extra);
      sheet.getRange(cells.length + 1, 1, batch.length, 1).setValues(batch);
      SpreadsheetApp.flush();
    }
    return result;
  } finally {
    lock.releaseLock();
  }
}

function api(cmd) {
  const user = session_();
  if (
    !cmd ||
    !Core.allowed(user.role, cmd.action, cmd.status) ||
    !["read", "vehicle", "editVehicle", "review", "reopen", "update"].includes(
      cmd.action,
    )
  )
    throw Error("Acesso negado");
  const cfg = config_();
  return transaction_(cfg, (data, append) => {
    if (cmd.action !== "read") {
      if (cmd.revision !== data.revision)
        throw Error("Base alterada. Atualize a página.");
      const fields = {};
      for (const key of [
        "action",
        "id",
        "version",
        "prefix",
        "identification",
        "model",
        "notes",
        "note",
        "category",
        "status",
      ]) {
        if (cmd[key] === undefined) continue;
        if (typeof cmd[key] !== "string") throw Error("Campo inválido");
        fields[key] = cmd[key];
      }
      append({
        type: "change",
        date: new Date().toISOString(),
        cmd: fields,
        user,
      });
    }
    return { data, user };
  });
}

// Private editor/clock entry points. Never accept a spreadsheet ID from the browser.
function previewHistory_() {
  const user = session_();
  if (user.role !== Core.roles[0]) throw Error("Acesso negado");
  return sync_(config_(), user, true);
}
function importHistory_() {
  const user = session_();
  if (user.role !== Core.roles[0]) throw Error("Acesso negado");
  return sync_(config_(), user);
}
function capture_() {
  const cfg = config_();
  const email = Session.getEffectiveUser().getEmail().toLowerCase();
  if (
    !email ||
    email !== cfg.triggerOwner ||
    PropertiesService.getScriptProperties().getProperty("role:" + email) !==
      Core.roles[0]
  )
    throw Error("Gatilho não autorizado");
  return sync_(cfg, { name: email, role: Core.roles[0] });
}
function sync_(cfg, user, dryRun = false) {
  return transaction_(
    cfg,
    (db, append) => {
      const book = SpreadsheetApp.openById(cfg.source);
      const source = book.getSheets().find((s) => s.getSheetId() === cfg.gid);
      const zone = cfg.sourceTimeZone ?? "America/Manaus";
      if (
        !source ||
        !["America/Manaus", "America/Puerto_Rico"].includes(zone) ||
        book.getSpreadsheetTimeZone() !== zone
      )
        throw Error("Confira a aba e o fuso da origem");
      const [header, ...rows] = source.getDataRange().getValues();
      const positional = cfg.profile === "checklist73";
      const map = positional ? {} : cfg.columns;
      const review = [];
      if (
        !Array.isArray(cfg.headers) ||
        JSON.stringify(header) !== JSON.stringify(cfg.headers) ||
        !header.every(
          (h) =>
            typeof h === "string" &&
            h.trim() &&
            !["__proto__", "constructor", "prototype"].includes(h),
        ) ||
        (!positional && new Set(header).size !== header.length) ||
        !map ||
        (!positional &&
          !["date", "prefix", "issue"].every((k) => header.includes(map[k]))) ||
        !Object.values(map).every((h) => header.includes(h)) ||
        !Array.isArray(cfg.noIssue)
      )
        throw Error("Revise os cabeçalhos e o mapeamento");
      const existing = new Map(db.checks.map((r) => [r.id, r]));
      const seen = new Set();
      let imported = 0;
      const pending = [];
      rows.forEach((cells, i) => {
        if (cells.every((v) => v === "")) return;
        const parsed = positional
          ? Core.checklist73(header, cells, i + 2, cfg.noIssue)
          : null;
        const original =
          parsed?.original ??
          Object.fromEntries(header.map((h, j) => [h, cells[j]]));
        const value = (k) =>
          map[k] ? String(original[map[k]] ?? "").trim() : "";
        const date = positional ? cells[0] : original[map.date];
        const prefix = parsed?.prefix ?? value("prefix").toUpperCase();
        if (parsed?.reasons.length) {
          review.push({ line: i + 2, reasons: parsed.reasons });
          return;
        }
        if (
          Object.prototype.toString.call(date) !== "[object Date]" ||
          !Number.isFinite(+date) ||
          !/^[A-Z0-9-]{2,20}$/.test(prefix) ||
          (map.id && !value("id"))
        )
          throw Error("Registro inválido na linha " + (i + 2));
        const id = map.id ? "R-" + value("id") : "L-" + (i + 2);
        if (seen.has(id))
          throw Error("Identificador repetido na linha " + (i + 2));
        seen.add(id);
        const row = {
          id,
          date: date.toISOString(),
          prefix,
          driver: value("driver"),
          shift: value("shift"),
          service:
            map.service && original[map.service] instanceof Date
              ? new Date(+original[map.service] - 14400000)
                  .toISOString()
                  .slice(0, 10)
              : value("service"),
          issue: cfg.noIssue.includes(value("issue")) ? "" : value("issue"),
          category: value("category"),
          source: "Google Forms · " + cfg.gid + " · linha " + (i + 2),
          original,
          ...(parsed
            ? {
                driver: parsed.driver,
                shift: parsed.shift,
                reports: parsed.reports,
                issue: parsed.issue,
              }
            : {}),
        };
        const old = existing.get(id);
        if (old) {
          if (
            JSON.stringify(old.original) !== JSON.stringify(original) ||
            old.prefix !== prefix ||
            old.date !== row.date ||
            old.issue !== row.issue ||
            old.driver !== row.driver ||
            old.service !== row.service ||
            old.category !== row.category ||
            old.shift !== row.shift
          )
            throw Error(
              "Resposta alterada na linha " +
                (i + 2) +
                ". Reconcilie a origem.",
            );
        } else pending.push(row);
      });
      if (db.checks.some((r) => !seen.has(r.id)))
        throw Error("Resposta ausente. Reconcilie a origem.");
      pending.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
      for (const row of pending) {
        append({ type: "import", date: new Date().toISOString(), row, user });
        imported++;
      }
      return {
        total: seen.size + review.length,
        review,
        imported: dryRun ? 0 : imported,
        existing: existing.size,
        candidates: pending.length,
        reports: pending.reduce(
          (n, r) => n + (r.reports?.length ?? Number(Boolean(r.issue))),
          0,
        ),
      };
    },
    dryRun,
  );
}
