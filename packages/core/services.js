// Sheets stores normalized UTC ISO timestamps. Manaus is UTC-4.
export const serviceDay = (iso) =>
  new Date(Date.parse(iso) - 14400000).toISOString().slice(0, 10);
export function services(checks, date) {
  const next = new Map(),
    rows = [];
  for (const check of [...checks].sort((a, b) =>
    b.date.localeCompare(a.date),
  )) {
    const first = next.get(check.prefix);
    next.set(check.prefix, check);
    if (serviceDay(check.date) !== date) continue;
    const kmFinal = Number.isSafeInteger(first?.kmInitial)
      ? first.kmInitial
      : null;
    const delta =
      kmFinal !== null && Number.isSafeInteger(check.kmInitial)
        ? kmFinal - check.kmInitial
        : null;
    rows.push({
      check,
      kmFinal,
      nextDate: first?.date ?? null,
      inconsistent: delta !== null && delta < 0,
      distance: delta !== null && delta >= 0 ? delta : null,
    });
  }
  return rows;
}
