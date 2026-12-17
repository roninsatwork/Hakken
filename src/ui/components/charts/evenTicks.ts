/**
 * Which labels a time axis shows: evenly spaced, always the last point, and never two too close to read. Recharts'
 * own choice (`preserveEnd`, `minTickGap`) dropped a label next to the last one and left an odd gap, so Running costs
 * showed 15 Dec then 17 Dec with no 16 Dec (Anthony, 17 December 2026: "why is the chart missing a date label").
 *
 * With room for every label, every label shows. Without, every second, third and so on, counted back from the last,
 * so the gaps are all the same.
 */
export const DAY_LABEL_WIDTH = 64;

export function evenTicks<Value>(values: readonly Value[], width: number, labelWidth = DAY_LABEL_WIDTH): Value[] {
  if (values.length === 0) return [];
  const room = Math.max(2, Math.floor(width / labelWidth));
  const step = Math.max(1, Math.ceil(values.length / room));
  const picked: Value[] = [];
  for (let at = values.length - 1; at >= 0; at -= step) picked.unshift(values[at]);
  return picked;
}
