import { barePage } from "./topicOwnPages";
import { samePage } from "./topicalAuthority";
import { readingAge, writingFaults } from "./writingRules";
import type { WrittenStep } from "./topicSteps";

/**
 * What to do for a key topic, written by Ask Hakken (Anthony, 10 December 2026: "ask hakken needs to write the what to do
 * section for the topical authority pages", and of the specialist, "why have specialist agents with knowledge if [we] dont use
 * them"). Code finds the short list from saved figures (`topicFindings.ts`), Jev answers what can't be counted, the Topical
 * Authority specialist chooses the steps from it (`topicBrief.ts`) and the Head of Strategy writes them up. Code gives every
 * figure and holds the words to them (stage 3 of `docs/plans/active/what-to-do-plan-2026-12-10.md`).
 *
 * Free of Convex functions, so the run and the tests share one copy.
 */

export type PlacedKeyword = { keyword: string; topicKey: string; volume: number; places: readonly { site: number; position: number; page: string }[] };
/** What kind of page ranks: a new page of another kind rarely does. */
export type PageKind = "EXAMPLES" | "GUIDE" | "SERVICE";
/** `terms`: the trade words in a point that have no plainer word, kept as they are. */
export type Point = { lacks: string; todo: string; terms: string[] };
/** Why a page is behind, where something saved shows it, with the change that answers it. */
export type Why = { why: string; todo: string; page: string | null; terms: string[] };
/** One step with what may be said of it: the facts code wrote and what the specialist said to do. `isNew`: the website has no page for it. */
export type ToWrite = { id: string; thing: string; ours: string | null; theirs: string; isNew: boolean; facts: string[]; points: Point[]; why?: Why; kind?: PageKind };

/** Things on a topic's list, at most. */
export const MOST_THINGS = 6;

/** What a key topic covers, as a list: "Online shops, Shopify and WooCommerce" is three things. Its name, where it says nothing. */
export function thingsIn(name: string, covers: string): string[] {
  const things = covers.split(/,\s*|\s+and\s+/).map((each) => each.trim().replace(/\.$/, "")).filter(Boolean);
  return [...new Set(things.length ? things : [name])].slice(0, MOST_THINGS);
}

/** The kind of page an address is: "/insights/17-best-architect-websites" is a list of examples, whatever it would sell. */
export function kindOfPage(page: string): PageKind {
  const last = barePage(page).split("/").pop() ?? "";
  if (/(?:^|-)(?:best|top|examples?|inspiration)(?:-|$)|^\d+-/.test(last)) return "EXAMPLES";
  return /\/(?:blog|insights?|hub|news|guides?|articles?|journal|resources?|learn)\//i.test(page) || /^(?:how|what|why|when)-/.test(last) ? "GUIDE" : "SERVICE";
}

/** A page's main heading, from its saved words. */
export const mainHeading = (text: string): string | null => /^#\s+(.+)$/m.exec(text)?.[1]?.replace(/[*_`"\\]/g, "").trim() || null;
/** Words that leave the owner to say whether they do it, when their own website says. */
const UNSURE = /\bif you(?:'re| are)?\b/i;

// ── 4. Ask Hakken writes it ────────────────────────────────────────────────

/** The Head of Strategy's job when it writes a key topic's What to do for Ask Hakken. */
export const TEAM_TASK = [
  "You are writing What to do for one of a business's key topics, for its owner to read and hand to whoever looks after the website.",
  "Code has compared the business's pages with the tracked websites' pages that sell the same thing, and the Topical Authority specialist has chosen the steps. Each thing below comes with what to do and the facts. Turn each into one clear step, as a senior adviser would say it.",
  "First write `stand`: where the business stands in this key topic, from `standing`, in two to four short sentences. Like for like only. Say where it's ahead and where it's behind. Where a thing's facts say nothing shows why it's behind, say \"we don't know why yet\".",
].join("\n");

export const TEAM_FIXED = [
  "Reply with only JSON: {\"stand\": [\"…\"], \"steps\": [{\"id\": \"…\", \"title\": \"…\", \"paragraphs\": [\"…\", \"…\"]}]}, one step for each id, in the order given. Where there are no things, \"steps\" is empty and `stand` says nothing more is worth doing yet.",
  "\"title\": what to do, in 14 words at most, starting with a verb and naming the one change that matters most. Where a thing has `why`, that's the change its `do` asks for. Never only \"improve\" or \"update\" a page.",
  "Where a thing has `why`, the first paragraph says why the page is behind, with the figures that show it. The second says what to do about it. Keep \"most likely\".",
  "\"paragraphs\": after those, one short one for each point given, saying exactly what to add or change, then a last one saying why, from the facts. Name your page by its address, where there is one, and the tracked website's page by its address. Never give a figure twice.",
  "A thing whose page is \"none yet\" needs a new page. Its title says to make it, and what kind of page it is where `pageKind` says.",
  "Say only what the points and the facts say. Add no reason, no figure and no promise of a result. Never ask for prices, reviews, team members or hosting. Never write \"If you offer\".",
  "Keep every number and address exactly as given, and a search in quotes word for word. You needn't use every fact.",
  "Write to the owner as \"you\", at a reading age of 12, in short sentences and everyday words. Keep each of `keepWords` as it is, as a plainer word would mean something else. No dashes or colons joining two ideas, and no comma before the \"and\" that ends a list.",
].join("\n");

const KIND_WORDS: Record<PageKind, string> = { EXAMPLES: "a list of good examples", GUIDE: "a guide", SERVICE: "a page that sells the service" };

export const teamPrompt = (business: string, topic: string, things: readonly ToWrite[], standing: readonly string[] = []): string => JSON.stringify({
  business, keyTopic: topic, standing,
  things: things.map(({ id, thing, ours, theirs, isNew, facts, points, why, kind }) => ({ id, thing, yourPage: ours ?? "none yet", trackedPage: theirs, ...(isNew ? { todo: `Make a page for ${thing}.` } : {}), ...(kind ? { pageKind: KIND_WORDS[kind] } : {}), ...(why ? { why: { why: why.why, do: why.todo, ...(why.page ? { page: why.page } : {}) } } : {}), points: points.map(({ lacks, todo }) => ({ ...(lacks ? { lacks } : {}), do: todo })), keepWords: [...(why?.terms ?? []), ...points.flatMap((point) => point.terms)], facts })),
}, null, 1);

const numbersIn = (text: string) => (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((each) => each.replace(/,/g, ""));
const quotesIn = (text: string) => [...text.matchAll(/["“]([^"”]+)["”]/g)].map((match) => (match[1] ?? "").replace(/[.,?!]+$/, "").toLowerCase());
/** Pages named in the words. The slash of "A/B" or "and/or" isn't one. */
const addressesIn = (text: string) => (text.match(/(?:[a-z0-9-]+(?:\.[a-z0-9-]+)+|(?<![\w.-]))\/[a-z0-9][\w/.-]*/gi) ?? []).map((each) => samePage(each.replace(/[.,]+$/, "")).toLowerCase());
const MOST_AGE = 12;
const MOST_TITLE_WORDS = 14;

/** The reading age with each search, address, website and trade term counted as one short word, as nobody can write those plainer. */
export function stepAge(text: string, terms: readonly string[] = []): number {
  let plain = text.replace(/"[^"]*"|“[^”]*”/g, "it").replace(/\S*\/\S*|\S+\.[a-z]{2,}\b/gi, "it");
  for (const term of [...terms].sort((a, b) => b.length - a.length)) plain = plain.replace(new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi"), "it");
  return readingAge(plain) ?? 0;
}

export type CheckedStep = { id: string; step: WrittenStep | null; faults: string[] };

/** Each step held to its own points and facts, with what broke a rule in words it can be sent back. */
export function checkTeamSteps(answer: unknown, things: readonly ToWrite[]): CheckedStep[] {
  const rows = (answer as { steps?: unknown } | null)?.steps;
  return things.map((thing) => {
    const row = Array.isArray(rows) ? (rows as { id?: unknown; title?: unknown; paragraphs?: unknown }[]).find((each) => each?.id === thing.id) : undefined;
    const title = typeof row?.title === "string" ? row.title.trim().replace(/\.$/, "") : "";
    const paragraphs = Array.isArray(row?.paragraphs) ? row.paragraphs.filter((each): each is string => typeof each === "string" && !!each.trim()).map((each) => each.trim()) : [];
    if (!title || !paragraphs.length) return { id: thing.id, step: null, faults: ["It wasn't written."] };
    const all = [title, ...paragraphs].join(" ");
    const given = [thing.thing, ...thing.facts, ...thing.points.flatMap((point) => [point.lacks, point.todo]), ...(thing.why ? [thing.why.why, thing.why.todo] : [])].join(" ");
    const faults: string[] = [];
    const held = new Set(numbersIn(given));
    const added = numbersIn(all.replace(/\S*\/\S*/g, " ")).filter((each) => !held.has(each));
    if (added.length) faults.push(`It has ${added.join(", ")}, which isn't in its facts.`);
    const quotes = new Set(quotesIn(given));
    const madeUp = quotesIn(all).filter((each) => !quotes.has(each));
    if (madeUp.length) faults.push(`It quotes "${madeUp.join("\", \"")}", which isn't in its points or facts.`);
    const pages = new Set([thing.ours, thing.theirs, thing.why?.page ?? null, ...addressesIn(thing.facts.join(" "))].flatMap((each) => (each ? [samePage(each).toLowerCase()] : [])));
    const wrong = addressesIn(all).filter((each) => !pages.has(each));
    if (wrong.length) faults.push(`It names ${wrong.join(", ")}, which isn't one of its pages.`);
    if (thing.ours && !addressesIn(all).includes(samePage(thing.ours).toLowerCase())) faults.push(`It never names your page, ${thing.ours}.`);
    if (UNSURE.test(all)) faults.push("It says \"if you\". The points are only about what the business does, so say it plainly.");
    if (title.split(/\s+/).length > MOST_TITLE_WORDS) faults.push(`Its title is over ${MOST_TITLE_WORDS} words.`);
    const terms = [thing.thing, ...(thing.why?.terms ?? []), ...thing.points.flatMap((point) => point.terms)];
    for (const text of [title, ...paragraphs]) {
      for (const fault of writingFaults(text)) if (fault.rule !== "reading-age") faults.push(fault.fix);
      if (stepAge(text, terms) > MOST_AGE) faults.push(`"${text.slice(0, 80)}" reads at age ${stepAge(text, terms).toFixed(1)}. Use shorter sentences and plainer words, for age ${MOST_AGE}.`);
    }
    return { id: thing.id, step: { title, paragraphs }, faults };
  });
}

/** The ask for only the steps that broke a rule. */
export const teamAgainPrompt = (business: string, topic: string, things: readonly ToWrite[], checked: readonly CheckedStep[], standing: readonly string[] = []): string => {
  const bad = checked.filter((each) => each.faults.length);
  return [teamPrompt(business, topic, things.filter((thing) => bad.some((each) => each.id === thing.id)), standing), "Your last steps for these broke rules. Mend each one and keep what was right.", JSON.stringify(bad.map(({ id, step, faults }) => ({ id, ...(step ?? {}), wrong: faults })), null, 1)].join("\n\n");
};

/** Where the business stands, as a step of its own, so it's held to the same rules: only the facts given, and plain words. */
export const STAND = "stand";
export function checkStand(answer: unknown, topic: string, facts: readonly string[]): CheckedStep {
  const paragraphs = (answer as { stand?: unknown } | null)?.stand;
  const thing: ToWrite = { id: STAND, thing: topic, ours: null, theirs: "", isNew: false, facts: [...facts], points: [] };
  return checkTeamSteps({ steps: [{ id: STAND, title: "Where you stand", paragraphs: Array.isArray(paragraphs) ? paragraphs : [] }] }, [thing])[0] as CheckedStep;
}
