import { v, type Infer } from "convex/values";

/**
 * Insights' facts (docs/plans/active/insights-analyst-plan.md §2, §8, I21,
 * I45): every figure a specialist may use, read from where its source keeps
 * it, named by a key and labelled in plain words. A finding never types a
 * number: it names facts as `[[key]]` and the figure is filled in from the
 * reading, so a number in a finding is the number held — and the Editor can
 * check each comparison like with like from the facts' own spans, country
 * and source. Nothing here is stored; a finding keeps the few facts it used.
 */

export const FACT_UNITS = ["count", "money", "percent", "position", "seconds", "score", "ratio"] as const;
export type FactUnit = (typeof FACT_UNITS)[number];

export const FACT_SOURCES = ["searchConsole", "analytics", "market", "ai", "local", "crawl"] as const;
export type FactSource = (typeof FACT_SOURCES)[number];

export const factValidator = v.object({
  key: v.string(),
  value: v.number(),
  unit: v.union(...FACT_UNITS.map((unit) => v.literal(unit))),
  source: v.union(...FACT_SOURCES.map((source) => v.literal(source))),
  /** Plain words: "Google clicks in the United Kingdom". The span is said by `from` and `to`. */
  label: v.string(),
  from: v.optional(v.string()),
  to: v.optional(v.string()),
  /** The home country it counts (`gbr`), "world" for every country; absent where the source has no country. */
  country: v.optional(v.string()),
  /** A money fact's currency (`GBP`). */
  currency: v.optional(v.string()),
});
export type Fact = Infer<typeof factValidator>;

/** The facts by key. */
export function factsByKey(facts: readonly Fact[]): Map<string, Fact> {
  return new Map(facts.map((fact) => [fact.key, fact]));
}

/** A day shifted by whole days, as `YYYY-MM-DD`. */
export function shiftDay(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const COUNT = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const ONE = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });

/** A fact as a reader sees it: "1,070", "£520", "7.3%", "13.8", "1m 12s". */
export function formatFact(fact: Pick<Fact, "value" | "unit" | "currency">): string {
  if (fact.unit === "money") {
    try {
      return new Intl.NumberFormat("en-GB", { style: "currency", currency: fact.currency ?? "GBP", maximumFractionDigits: 0 }).format(fact.value);
    } catch {
      return COUNT.format(fact.value);
    }
  }
  if (fact.unit === "percent") return `${ONE.format(fact.value)}%`;
  if (fact.unit === "position" || fact.unit === "score") return ONE.format(fact.value);
  // A ratio (people for one conversion) reads as a whole number of people.
  if (fact.unit === "ratio") return COUNT.format(fact.value);
  if (fact.unit === "seconds") {
    const seconds = Math.round(fact.value);
    return seconds >= 60 ? `${Math.floor(seconds / 60)}m ${seconds % 60}s` : `${seconds}s`;
  }
  return COUNT.format(fact.value);
}

/** `[[key]]` in a finding's words. */
const NAMED = /\[\[([^\]]+)\]\]/g;

/** The facts a text names. */
export function namedFacts(text: string): string[] {
  return [...text.matchAll(NAMED)].map((match) => match[1].trim());
}

/**
 * A finding's words with each named fact filled in, and the names no fact
 * answers — a finding naming a fact that isn't held is sent back, never
 * published with a gap (I21).
 */
export function fillFacts(text: string, facts: ReadonlyMap<string, Fact>): { text: string; missing: string[] } {
  const missing: string[] = [];
  const filled = text.replace(NAMED, (whole, name: string) => {
    const fact = facts.get(name.trim());
    if (!fact) {
      missing.push(name.trim());
      return whole;
    }
    return formatFact(fact);
  });
  return { text: filled, missing };
}
