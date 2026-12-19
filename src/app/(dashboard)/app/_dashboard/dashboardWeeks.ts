/** Monday of a day's week, `YYYY-MM-DD`: the client Dashboard's weekly charts add their days up by it. */
export function weekOf(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

/**
 * Days added up week by week, oldest week first: each week's Monday as `day`, the newest day in it as `lastDay`, and its
 * total. The last week's `lastDay` is the chart's last day, so the chart marks Google's updates up to it (`chartDates`),
 * not only up to that week's Monday: an update starting on Wednesday 16 December 2026 had no G.
 */
export function weeksOf<Day extends { day: string }, Total>(
  days: readonly Day[],
  empty: () => Total,
  add: (total: Total, day: Day) => Total,
): Array<{ day: string; lastDay: string; total: Total }> {
  const weeks = new Map<string, { day: string; lastDay: string; total: Total }>();
  for (const day of days) {
    const monday = weekOf(day.day);
    const week = weeks.get(monday) ?? { day: monday, lastDay: day.day, total: empty() };
    weeks.set(monday, { day: monday, lastDay: day.day > week.lastDay ? day.day : week.lastDay, total: add(week.total, day) });
  }
  return [...weeks.values()].sort((one, other) => one.day.localeCompare(other.day));
}
