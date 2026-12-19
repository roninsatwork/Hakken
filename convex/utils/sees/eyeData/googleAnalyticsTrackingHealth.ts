import { inCheckOrder } from "../analytics";

/**
 * What Google Analytics' Tracking health hands its eye (`tracking-health/page.tsx`), and what a check's own page hands its
 * (`tracking-health/check/page.tsx`), built in one place for the screens and their tests. The fixed "How it gets fixed"
 * line came off a check's page on 12 December 2026 (advice-in-ask-hakken-2026-12-12.md: "no advice on screens on the user
 * frontend only through the eye"), so the eye works out what to do from these figures when it's pressed. The checks the
 * weekly run keeps (`googleAnalyticsHealth.ts`, `checksOf`) and the page's own words come in; the figures come out.
 * Nothing here is asked of Google, and no money: a check about a conversion's value hands no figure.
 */

/**
 * What "Where visitors came from" found missing, the larger of the two, as its only name: a first page, or a channel.
 * Its words name the one it is (18 December 2026: one website's page said 30 visits had no channel, and 29 had one).
 */
export const NO_FIRST_PAGE = "FIRST_PAGE";
export const NO_CHANNEL = "CHANNEL";

/** A check as the weekly run keeps it on the connection. */
export type HealthCheckForEye = { check: string; passing: boolean; names?: readonly string[]; others?: readonly string[]; count?: number; share?: number };
/** A check as the page shows it, in the reader's words: its name, its result, what it found, why it matters and what it affects. */
export type HealthCheckWords = { name: string; result: string; found: string; why: string; affects: string };
/** What the connection keeps beside the checks: its events, and the visits and events on each of the property's addresses. */
export type HealthForEye = {
  checks: readonly HealthCheckForEye[];
  events: ReadonlyArray<{ eventName: string; counted: boolean; lastThirtyDays: number }> | null;
  hostVisits: ReadonlyArray<{ host: string; visits: number }> | null;
  hostConversions: ReadonlyArray<{ host: string; conversions: number }> | null;
};
type Row = Record<string, unknown>;

/** What a check's result means for the reader: some figures are off, it found something that changes none, or all's well. */
export type HealthResult = "off" | "none" | "good";
/** The results, those not right first: the table's opening order. */
export const HEALTH_RESULTS: readonly HealthResult[] = ["off", "none", "good"];
/** Checks that found something real but change no figure a client reads: other websites are left out, and no page shows value. */
const NO_EFFECT = new Set(["STRANGERS", "NO_VALUE"]);

export function healthResult(check: Pick<HealthCheckForEye, "check" | "passing">): HealthResult {
  if (check.passing) return "good";
  return NO_EFFECT.has(check.check) ? "none" : "off";
}

/** Checks whose names are events counted as conversions: said as so many of the events counted. */
const OF_COUNTED = new Set(["NEVER_HAPPENS", "SOMETHING_ELSE", "COUNTED_TWICE", "STEP_COUNTED"]);
/** Checks whose names are events, named in the reader's words on a check's own page. */
const NAMES_EVENTS = new Set(["NEVER_HAPPENS", "ENQUIRY_UNCOUNTED", "NO_VALUE", "SOMETHING_ELSE", "COUNTED_TWICE", "STEP_COUNTED"]);
/** Checks whose names are addresses; the two of them whose addresses carry their visits or events in the last 30 days. */
const NAMES_ADDRESSES = new Set(["STRANGERS", "SELF_REFERRAL", "PAYMENT_REFERRALS", "CONVERSIONS_ELSEWHERE"]);
const ADDRESS_VISITS = "STRANGERS";
const ADDRESS_EVENTS = "CONVERSIONS_ELSEWHERE";
/** The check whose names are pages: the few Google counts most often in one visit. */
const NAMES_PAGES = "COUNTED_AGAIN";

const sum = (rows: ReadonlyArray<{ value: number }>) => rows.reduce((total, row) => total + row.value, 0);
const counted = (health: HealthForEye) => (health.events ?? []).filter((event) => event.counted).length;
const visitsOnEveryAddress = (health: HealthForEye) => sum((health.hostVisits ?? []).map((one) => ({ value: one.visits })));
const eventsOnEveryAddress = (health: HealthForEye) => sum((health.hostConversions ?? []).map((one) => ({ value: one.conversions })));

/**
 * One check as a row: the page's words, whether it puts figures out, and the figures behind what it found, each beside the
 * whole it's a part of, so the eye can say "2 of the 5 events" rather than a bare count.
 */
function checkRow(health: HealthForEye, check: HealthCheckForEye, said: HealthCheckWords): Row {
  const names = check.names ?? [];
  const failing = !check.passing;
  const figures: Row = {};
  if (failing && OF_COUNTED.has(check.check) && names.length > 0) Object.assign(figures, { events: names.length, eventsCounted: counted(health) });
  if (failing && check.check === ADDRESS_VISITS && check.count !== undefined) Object.assign(figures, { visits: check.count, visitsEveryAddress: visitsOnEveryAddress(health) });
  if (failing && check.check === ADDRESS_EVENTS && check.count !== undefined) Object.assign(figures, { events: check.count, eventsEveryAddress: eventsOnEveryAddress(health) });
  if (failing && (check.check === "SELF_REFERRAL" || check.check === "PAYMENT_REFERRALS") && check.count !== undefined) figures.visits = check.count;
  // The visits whose channel or first page Google knows, out of the visits the check read: the page's "88 in 100" box.
  if (check.check === "TOO_MUCH_UNKNOWN" && check.count !== undefined && check.share !== undefined && check.share > 0) {
    const all = Math.round(check.count / check.share);
    Object.assign(figures, { visitsKnown: all - check.count, visitsUnknown: check.count, visitsAll: all });
  }
  if (failing && check.check === "SUDDEN_FALL" && check.share !== undefined) figures.fellPercent = Math.round(check.share * 1000) / 10;
  if (failing && check.check === "TRACKING_STOPPED" && names[0]) figures.noVisitsOn = names[0];
  if (failing && check.check === NAMES_PAGES && check.count !== undefined) figures.pages = check.count;
  if (failing && check.check === "ENQUIRY_UNCOUNTED" && check.count !== undefined) figures.timesIn12Months = check.count;
  return {
    name: said.name,
    result: said.result,
    found: said.found,
    affects: said.affects,
    passing: check.passing,
    figuresOut: healthResult(check) === "off",
    ...figures,
  };
}

/** The checks as the table opens: those not right first, then those with no effect, each part the costliest first. */
function inTableOrder<T extends HealthCheckForEye>(checks: readonly T[]): T[] {
  const order = inCheckOrder(checks).map((check) => check.check);
  const rank = (check: T) => HEALTH_RESULTS.indexOf(healthResult(check)) * order.length + order.indexOf(check.check);
  return [...checks].sort((left, right) => rank(left) - rank(right));
}

/**
 * Tracking health's eye: every check, one row each as the table opens, with how many are not right and the events counted
 * (the Events box's whole). Undefined until the weekly run has checked anything.
 */
export function trackingHealthEyeData(health: HealthForEye | null | undefined, said: (check: HealthCheckForEye) => HealthCheckWords): Row | undefined {
  if (!health || health.checks.length === 0) return undefined;
  return {
    checksRun: health.checks.length,
    checksNotRight: health.checks.filter((check) => healthResult(check) === "off").length,
    eventsCounted: counted(health),
    checks: inTableOrder(health.checks).map((check) => checkRow(health, check, said(check))),
  };
}

/**
 * A check's own page's eye: the check's row, why it matters, and what it names when it isn't all good, as its table lists
 * them: its events with their times in the last 30 days, its addresses with their visits or events, or its pages.
 */
export function trackingCheckEyeData(health: HealthForEye, check: HealthCheckForEye, said: HealthCheckWords, eventName: (name: string) => string): Row {
  const row: Row = { ...checkRow(health, check, said), why: said.why };
  if (check.passing) return row;
  const names = check.names ?? [];
  if (NAMES_EVENTS.has(check.check)) {
    const timesOf = (name: string) => (health.events ?? []).find((event) => event.eventName === name)?.lastThirtyDays ?? null;
    const named = [...new Set([...names, ...(check.check === "COUNTED_TWICE" ? check.others ?? [] : [])])];
    row.namedEvents = named
      .map((name) => ({ name: eventName(name), inGoogleAnalytics: name, timesLast30Days: timesOf(name) }))
      .sort((left, right) => (right.timesLast30Days ?? -1) - (left.timesLast30Days ?? -1));
  } else if (NAMES_ADDRESSES.has(check.check)) {
    const figures = new Map<string, number>(check.check === ADDRESS_EVENTS
      ? (health.hostConversions ?? []).map((one) => [one.host, one.conversions])
      : (health.hostVisits ?? []).map((one) => [one.host, one.visits]));
    const field = check.check === ADDRESS_EVENTS ? "eventsLast30Days" : check.check === ADDRESS_VISITS ? "visitsLast30Days" : null;
    row.namedAddresses = [...names]
      .sort((left, right) => (figures.get(right) ?? 0) - (figures.get(left) ?? 0))
      .map((host) => ({ name: host, ...(field && figures.has(host) ? { [field]: figures.get(host) } : {}) }));
  } else if (check.check === NAMES_PAGES) {
    row.namedPages = names.map((path) => ({ name: path }));
  }
  return row;
}
