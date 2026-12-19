/** Monday of a day's week, `YYYY-MM-DD`: the client Dashboard's weekly charts add their days up by it. */
export function weekOf(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

/**
 * A year's days from its first whole week: the week the year's first day cuts is left out. Drawn, it read as a fall: the week
 * of 15 December 2025 showed 42 clicks and had 101 (google-update-lengths-plan-2026-12-19.md).
 */
export function wholeWeeks<Day extends { day: string }>(days: readonly Day[]): Day[] {
  const first = days[0]?.day;
  if (!first || weekOf(first) === first) return [...days];
  return days.filter((day) => weekOf(day.day) !== weekOf(first));
}

/**
 * A week's row, dated to its last day held, so a Google update that started after its Monday is marked. A week still going is
 * drawn as a part of one, so it doesn't read as a fall.
 */
export function weekRow(monday: string, newest: string, label: string, value: number) {
  const sunday = new Date(Date.parse(`${monday}T00:00:00Z`) + 6 * 86_400_000).toISOString().slice(0, 10);
  return { day: monday, lastDay: sunday < newest ? sunday : newest, label, value, ...(sunday > newest ? { part: true } : {}) };
}
