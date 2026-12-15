import { weekStart } from "@/convex/utils/searchConsolePacks";

/**
 * The rule every `ChartExplorer` follows (docs/developer/screen-kit.md, "Configurable charts"; Anthony, 2026-10-20:
 * "I think this is great, let's lock this in as a component style"): the step the page's dates call for, which steps
 * are whole and whether a year before can be compared. Plain code, so a chart and its tests share one rule; what a step
 * holds is each chart's own. The Up or down table that sat under every chart came off on 15 December 2026 (Anthony:
 * "Remove it everywhere"): on Last month it read only the last day and the last three.
 */

export type ExplorerStep = "day" | "week" | "month";

/** A step's dates: its key (the day, its week's Monday, or its month) and the first and last days held in it. */
export type StepSpan = { key: string; first: string; last: string };

const DAY_MS = 86_400_000;
const shift = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/**
 * The step the page's dates call for ("this should be automatic from the date range"; calendar-periods-plan.md, rule
 * 8): days for the weeks and months, weeks for the quarters, months for the year — the same rule as every chart. The
 * page's step menu can change it, and the explorer follows the menu.
 */
export function stepFor(period: string): ExplorerStep {
  return period === "last12Months" ? "month" : period === "last3Months" || period === "last6Months" ? "week" : "day";
}

// Every period is set against the same dates last year since 15 December 2026 (Anthony: "if a chart has a comparison it
// needs the same period last year"): the dates are `sameDatesYearBefore` (convex/utils/calendarPeriods.ts), drawn where
// the section keeps them at the chart's step. The rule that allowed Last 12 months alone went.

/** A step's key for a day: the day, its week's Monday, or its month. */
export const stepKey = (day: string, step: ExplorerStep) => (step === "day" ? day : step === "week" ? weekStart(day) : day.slice(0, 7));

/** A step's last day. */
function stepEnd(key: string, step: ExplorerStep): string {
  if (step === "day") return key;
  if (step === "week") return shift(key, 6);
  const [year, month] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

/**
 * A step held only in part — the month or week still going, or one the dates cut — is drawn as a part of one, so its
 * dip reads as fewer days rather than a fall.
 */
export const whole = (span: StepSpan, step: ExplorerStep) => span.last >= stepEnd(span.key, step) && span.first === (step === "month" ? `${span.key}-01` : span.key);
