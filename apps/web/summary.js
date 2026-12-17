export function describe(issue) {
  const parts = issue.split(" · ");
  const items = [];
  let i = 0;
  while (i + 1 < parts.length) {
    const field = parts[i].match(/^[^[]*\[([^\]]+)\]$/);
    const value = parts[i + 1].trim().toLowerCase();
    if (!field || !/^(com altera[çc][ãa]o|careca)\.*$/.test(value)) break;
    const name = field[1]
      .trim()
      .toLowerCase()
      .replace(/\b(abs|gps|led|usb)\b/g, (x) => x.toUpperCase());
    items.push(name + (value.startsWith("careca") ? " (careca)" : ""));
    i += 2;
  }
  const list = items.join(", ");
  return {
    note: parts.slice(i).join(" · "),
    items: list.charAt(0).toUpperCase() + list.slice(1),
  };
}

export function summarize(rows) {
  const vehicles = new Map();
  for (const row of [...rows].sort(
    (a, b) => Date.parse(b.date) - Date.parse(a.date),
  )) {
    if (!vehicles.has(row.prefix)) vehicles.set(row.prefix, new Map());
    const group = vehicles.get(row.prefix);
    const key = JSON.stringify([
      row.category,
      row.status,
      row.issue.trim().replace(/\s+/g, " "),
    ]);
    const existing = group.get(key);
    if (existing) existing.count++;
    else group.set(key, { ...row, ...describe(row.issue), count: 1 });
  }
  return vehicles;
}

// The checklist joins category reports with " | ". Keep the raw record for details.
export function gridSummary(issue) {
  const parts = String(issue || "")
    .split(/ \| (?=[^|]+? — )/)
    .map((part) => {
      const match = part.match(/^([^|]+?) — (.*)$/s);
      const { note, items } = describe(match?.[2] ?? part);
      return { category: match?.[1] || "", note, items };
    });
  const chosen = parts.find((p) => p.note) || parts[0];
  return {
    category: chosen.category,
    text: chosen.note || chosen.items || "—",
    extra: parts.length - 1,
  };
}
