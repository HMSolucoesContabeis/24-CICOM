// Keep the original form value in the appendix.
export function shortShift(value) {
  const scale = value.match(/\b(\d{1,2})\s*[x×]\s*(\d{1,2})\b/i);
  if (scale) return scale[1] + "x" + scale[2];
  const hours = value.match(
    /\b([01]?\d|2[0-3])(?:h|:)?([0-5]\d)?\s*(?:às|as|a|-|–)\s*([01]?\d|2[0-3])(?:h|:)?([0-5]\d)?\b/i,
  );
  if (!hours) return value;
  const time = (h, m) => h.padStart(2, "0") + "h" + (m && m !== "00" ? m : "");
  return time(hours[1], hours[2]) + " às " + time(hours[3], hours[4]);
}
