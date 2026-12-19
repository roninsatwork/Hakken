/**
 * Every chart over time has its Google updates drop-down, or says why not (google-update-lengths-plan-2026-12-19.md; Anthony,
 * 19 December 2026: "this will apply to all charts over time anywhere in the app outside of hero boxes"). A chart whose rows
 * carry a `day` tells the tests' setup as it draws whether the card round it was given `updates`. One with none fails its
 * screen's tests, so a new chart can't miss it. `src/chart-updates-drift.test.ts` names the files that say "checks".
 *
 * One whose rows are named by a day or a month but carry no `day` fails too: rich results' months and Clarity's recordings
 * each day had none, so nothing missed the drop-down on them (19 December 2026).
 */
const MONTH = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)[a-z]*";
const A_DATE = new RegExp(`^(?:\\d{1,2} ${MONTH}(?: \\d{2,4})?|${MONTH}(?: \\d{2,4})?(?: so far)?)$`);
const namedByDate = (labels: readonly unknown[]) => labels.length > 1 && labels.every((label) => typeof label === "string" && A_DATE.test(label));

export function judgeDatedChart({ dated, told, labels }: { dated: boolean; told: boolean; labels: readonly unknown[] }): void {
  if (!dated && !told && namedByDate(labels)) {
    throw new Error(`A chart over time was drawn from rows with no day (${labels.slice(0, 3).join(", ")}…), so it has no Google updates. Make its rows with \`datedRow\` or \`monthRow\`, and give its card \`updates\`.`);
  }
  if (!dated || told) return;
  throw new Error(
    "A chart over time was drawn with no Google updates drop-down. Give its card `updates` (ChartCard, SearchConsoleChartCard, "
    + "ChartExplorer, DaysChart or GainLossCard): where its two totals for each update come from, and its lines "
    + "(src/ui/components/charts/ChartUpdates.tsx). A chart drawn by hand with Recharts goes in DatedChart. One drawn from a "
    + "check about once a month, with no figure for each day, says updates=\"checks\".",
  );
}
