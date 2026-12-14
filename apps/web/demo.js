import { ingest, change } from "../../packages/core/index.js";
export function seed() {
  const db = { vehicles: [], checks: [], faults: [], log: [] };
  const prefix = (i) => "DEMO-" + String(i + 1).padStart(2, "0");
  const date = (d, h) => {
    const t = new Date();
    t.setUTCDate(t.getUTCDate() - d);
    t.setUTCHours(h, 15, 0, 0);
    return t.toISOString();
  };
  for (let i = 0; i < 24; i++)
    db.vehicles.push({
      id: prefix(i),
      prefix: prefix(i),
      model: i % 3 ? "Utilitário" : "Caminhonete",
      date: date(30, 12),
      status: "Em operação",
    });
  const issues = [
    ["Elétrica", "Farol esquerdo apagado"],
    ["Rodagem", "Desgaste do pneu"],
    ["Climatização", "Ar-condicionado sem refrigeração"],
    ["Elétrica", "Luz de freio apagada"],
    ["Carroceria", "Retrovisor danificado"],
    ["Elétrica", "Farol esquerdo apagado"],
  ];
  for (const [d, n] of Array.from(
    [12, 17, 10, 18, 14, 21, 15, 9, 12, 15, 8, 11, 14, 9].entries(),
  ).reverse()) {
    for (let j = 0; j < n; j++) {
      const id = "C" + (db.checks.length + 1),
        isFault = (j === n - 1 && d < 6) || (d === 0 && j >= 8);
      const i = isFault
        ? d
          ? d === 5
            ? 0
            : d
          : j === 11
            ? 0
            : j
        : (j + d) % 24;
      const [category, issue] = isFault ? issues[i % 5] : [];
      ingest(db, {
        id,
        prefix: prefix(i),
        date: date(d, 8 + (j % 14)),
        driver: "Condutor fictício " + (j + 1),
        category,
        issue,
        original: {
          "Condições gerais": issue || "Sem ressalvas",
          Limpeza: "Adequada",
        },
        source: "Simulador",
      });
      if (d || j < 7) db.checks[0].status = "Conferido";
    }
  }
  const user = { name: "Administração demo", role: "Administrador" };
  for (const [i, status, note] of [
    [4, "Em manutenção", "Substituição solicitada"],
    [3, "Indisponível", "Restrição confirmada"],
    [2, "Aguardando peça", "Pedido enviado"],
    [1, "Em manutenção", "Encaminhada à oficina"],
    [9, "Em manutenção", "Inspeção iniciada"],
    [8, "Indisponível", "Aguardando avaliação técnica"],
  ]) {
    const f = db.faults.find((x) => x.prefix === prefix(i));
    change(
      db,
      { action: "update", id: f.id, category: f.category, status, note },
      user,
    );
    db.log[0].date = f.updated = date(0, 10 + db.log.length);
  }
  return db;
}
