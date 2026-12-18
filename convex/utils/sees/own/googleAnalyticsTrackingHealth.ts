import { isNumber, named, partWithFacts, round1, rowsOf, type OwnFound, type Row } from "./shared";

/**
 * Tracking health's rules, and a check's own page's (advice-in-ask-hakken-2026-12-12.md): the figures behind what each check
 * found, each beside the whole it's part of, the checks that put figures out first, in the table's order. They read what
 * `trackingHealthEyeData` and `trackingCheckEyeData` hand the eye. A check with nothing to count (a day with no visits, a
 * sudden drop) has no finding: its row and its words still reach the writer. Never money: no check's value is handed.
 */

/** A check that puts figures out, one that changes none, and one that's all good, before the table's order is counted in. */
const SCORE_OUT = 2;
const SCORE_NO_EFFECT = 1;
const SCORE_GOOD = 0.5;
/** Taken off each row's score down the table, so the costliest check of each kind is said first. */
const SCORE_STEP = 0.01;
/** A check's addresses said one by one, at most: the busiest, where it names more than one, each after the check's own. */
const MOST_ADDRESSES = 2;
const SCORE_ADDRESS_BELOW = 0.1;

const figure = (row: Row, field: string): number | null => (isNumber(row[field]) ? (row[field] as number) : null);

/** The visits whose channel and first page Google knows, out of the visits the check read (the last 30 days', where they are held): the page's "88 in 100" box. */
function knownVisits(name: string, known: number, all: number, score: number): OwnFound {
  const share = round1((known / all) * 100);
  return {
    id: `holdsMost:came:visits:${name}`, kind: "holdsMost", list: "came", score,
    params: { name, measure: "visits", share, value: known, outOf: all, of: "the visits checked" },
    facts: [
      { key: "value", value: known, unit: "count", label: "visits checked whose channel and first page Google knows" },
      { key: "whole", value: all, unit: "count", label: "visits checked, out of the latest 30 days" },
      { key: "share", value: share, unit: "percent", label: "share of the visits checked whose channel and first page Google knows" },
    ],
  };
}

/** One check's figures, each beside its whole: so many of the events counted, of every address's visits or events, or of the visits. */
function checkFindings(row: Row, score: number): OwnFound[] {
  const name = named(row);
  if (!name) return [];
  const found: OwnFound[] = [];
  const events = figure(row, "events");
  const eventsCounted = figure(row, "eventsCounted");
  if (events && eventsCounted && events <= eventsCounted) found.push(partWithFacts("events", name, "events", events, eventsCounted, score, { of: "the events counted as conversions" }));
  const visits = figure(row, "visits");
  const everyAddress = figure(row, "visitsEveryAddress");
  if (visits && everyAddress && visits <= everyAddress) found.push(partWithFacts("addresses", name, "visits", visits, everyAddress, score, { of: "the visits on every address in the last 30 days" }));
  const eventsEveryAddress = figure(row, "eventsEveryAddress");
  if (events && eventsEveryAddress && events <= eventsEveryAddress) found.push(partWithFacts("addresses", name, "events", events, eventsEveryAddress, score, { of: "the events on every address in the last 30 days" }));
  const known = figure(row, "visitsKnown");
  const all = figure(row, "visitsAll");
  if (known !== null && all && known <= all) found.push(knownVisits(name, known, all, score));
  return found;
}

/** Tracking health: every check's figures, those not right first, then those with no effect, then the rest. */
export function trackingHealthFindings(data: Row): OwnFound[] {
  return rowsOf(data.checks).flatMap((row, at) => {
    const base = row.figuresOut === true ? SCORE_OUT : row.passing === false ? SCORE_NO_EFFECT : SCORE_GOOD;
    return checkFindings(row, base - at * SCORE_STEP);
  });
}

/** A check's own page: its figures, then its busiest addresses, each against every address's visits or events. */
export function trackingCheckFindings(data: Row): OwnFound[] {
  const base = data.figuresOut === true ? SCORE_OUT : data.passing === false ? SCORE_NO_EFFECT : SCORE_GOOD;
  const found = checkFindings(data, base);
  const addresses = rowsOf(data.namedAddresses);
  if (addresses.length < 2) return found;
  const wholes = [
    { field: "visitsLast30Days", measure: "visits", whole: figure(data, "visitsEveryAddress"), of: "the visits on every address in the last 30 days" },
    { field: "eventsLast30Days", measure: "events", whole: figure(data, "eventsEveryAddress"), of: "the events on every address in the last 30 days" },
  ];
  for (const { field, measure, whole, of } of wholes) {
    if (!whole) continue;
    addresses
      .flatMap((row) => (named(row) && figure(row, field) ? [{ host: named(row)!, value: figure(row, field)! }] : []))
      .sort((left, right) => right.value - left.value)
      .slice(0, MOST_ADDRESSES)
      .forEach((one, at) => found.push(partWithFacts("address", one.host, measure, one.value, whole, base - SCORE_ADDRESS_BELOW - at * SCORE_STEP, { of })));
  }
  return found;
}
