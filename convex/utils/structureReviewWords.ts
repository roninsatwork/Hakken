import { v, type Infer } from "convex/values";
import { factKey, formatFact, type Fact } from "./insightFacts";
import { typedNumbers } from "./insightEditor";
import { GROUND_RULES } from "./insightTeam";
import { writingFaults } from "./writingRules";
import { OTHER_SECTION, type PageFacts, type StructureFacts } from "./structureReview";

/**
 * What the Site structure reviewer writes about a review's facts, and the checks every line passes before it's saved
 * (site-structure-review-plan-2026-11-26.md phase 3). The reviewer reads only the facts, names each figure by its key
 * and never types a number (Insights' ground rules); each line is then held to the writing guide's rules
 * (`writingRules.ts`). An answer that fails is asked again once with its faults; one that fails twice is left out and
 * the run's log says why.
 */

export const REVIEWER_ROLE = "INSIGHTS_STRUCTURE";

/** The most pages one writing step reviews: a section's, at most `MOST_PAGES_A_SECTION`. */
export const PAGES_A_STEP = 15;
/** The most steps the plan gives. */
export const MOST_STEPS = 15;
/** The most rules for keeping the website tidy. */
export const MOST_TIDY = 8;

// ---------------------------------------------------------------------------------------------------------------------
// What is saved

export const PAGE_LABELS = ["KEEP", "CHANGE", "MERGE"] as const;
export type PageLabel = (typeof PAGE_LABELS)[number];
export const STEP_WHENS = ["FIRST", "NEXT", "LATER"] as const;

/** The parts of the review that aren't a Classification's own section. */
export const OWN_PARTS = ["stands", "sharing", "gaps", "blog", "filters", "sells"] as const;

export const sectionWordsValidator = v.object({ id: v.string(), closed: v.string(), paragraphs: v.array(v.string()) });
export const pageWordsValidator = v.object({
  path: v.string(),
  label: v.union(...PAGE_LABELS.map((label) => v.literal(label))),
  found: v.string(),
  do: v.array(v.string()),
});
export const planStepValidator = v.object({
  at: v.number(),
  when: v.union(...STEP_WHENS.map((when) => v.literal(when))),
  title: v.string(),
  sections: v.array(v.string()),
  issue: v.string(),
  pages: v.array(v.string()),
  tasks: v.array(v.string()),
  /** Searches a month for the keywords of the step's pages, worked out by code; null when none is known. */
  searches: v.union(v.number(), v.null()),
});
export const planWordsValidator = v.object({
  steps: v.array(planStepValidator),
  first: v.object({ says: v.array(v.string()), steps: v.array(v.object({ step: v.number(), words: v.string() })) }),
  tidy: v.array(v.string()),
});
export type SectionWords = Infer<typeof sectionWordsValidator>;
export type PageWords = Infer<typeof pageWordsValidator>;
export type PlanWords = Infer<typeof planWordsValidator>;

// ---------------------------------------------------------------------------------------------------------------------
// The facts, by key

const SC = "searchConsole" as const;
const GA = "analytics" as const;

/** Every figure the reviewer may name, each by its key. `pages` limits the pages' own figures to those named. */
export function reviewFacts(facts: StructureFacts, pages?: ReadonlySet<string>): Fact[] {
  const span = { from: facts.span.from, to: facts.span.to };
  const ga = facts.analytics ? { from: facts.analytics.from, to: facts.analytics.to } : {};
  const recent = facts.recent ? { from: facts.recent.from, to: facts.recent.to } : {};
  const before = facts.before ? { from: facts.before.from, to: facts.before.to } : {};
  const money = (value: number) => ({ value: Math.round(value) / 100, unit: "money" as const, ...(facts.currency ? { currency: facts.currency } : {}) });
  const sale = facts.saleWord === "SALES" ? "sales" : "conversions";
  const out: Fact[] = [];
  const add = (key: string, value: number | null, unit: Fact["unit"], source: Fact["source"], label: string, dates: object = span) => {
    if (value === null || !Number.isFinite(value)) return;
    out.push({ key, value, unit, source, label, ...dates });
  };
  add("site.clicks", facts.totals.clicks, "count", SC, "Clicks from Google");
  add("site.impressions", facts.totals.impressions, "count", SC, "Times Google showed the website's pages");
  add("site.pages", facts.totals.pagesShown, "count", SC, "Pages Google showed");
  add("site.shared", facts.totals.shared, "count", SC, "Keywords two or more pages share, each getting at least 1 in 10 of the impressions");
  if (facts.analytics) {
    add("site.visits", facts.totals.visits, "count", GA, "Visits", ga);
    add(`site.${sale}`, facts.totals.sales, "count", GA, `${sale} from those visits`, ga);
    if (facts.totals.worth > 0) out.push({ key: "site.worth", ...money(facts.totals.worth), source: GA, label: `What the ${sale} were worth`, ...ga });
    add("site.usual", facts.sells.usual, "ratio", GA, `Visits for one ${sale.slice(0, -1)}, the website's usual`, ga);
  }
  for (const type of facts.types) {
    add(factKey("type", type.type, "share"), share(type.clicks, facts.totals.clicks), "percent", SC, `${type.type} pages' share of the clicks`);
    add(factKey("type", type.type, "pages"), type.pages, "count", SC, `${type.type} pages Google showed`);
    add(factKey("type", type.type, "position"), type.position, "position", SC, `${type.type} pages' average position`);
  }
  for (const section of facts.sections) {
    const name = section.id === OTHER_SECTION ? "Other pages" : section.name;
    add(factKey("sec", section.id, "share"), section.share, "percent", SC, `${name}' share of the clicks`);
    add(factKey("sec", section.id, "clicks"), section.clicks, "count", SC, `${name}' clicks`);
    add(factKey("sec", section.id, "position"), section.position, "position", SC, `${name}' average position`);
    add(factKey("sec", section.id, "shared"), section.shared, "count", SC, `Keywords two of ${name}' pages share`);
    add(factKey("sec", section.id, "pages"), section.pagesShown, "count", SC, `${name}' pages Google showed`);
  }
  const keywords = new Map<string, { searches: number | null; position: number | null; impressions: number }>();
  for (const entry of [...facts.topKeywords, ...facts.sections.flatMap((section) => section.keywords)]) keywords.set(entry.keyword, entry);
  for (const gap of facts.gaps) if (!keywords.has(gap.keyword)) keywords.set(gap.keyword, { searches: gap.searches, position: gap.position, impressions: 0 });
  for (const [keyword, entry] of keywords) {
    add(factKey("kw", keyword, "searches"), entry.searches, "count", SC, `Searches a month for “${keyword}”`);
    add(factKey("kw", keyword, "position"), entry.position, "position", SC, `The website's average position for “${keyword}”`);
    if (entry.impressions > 0) add(factKey("kw", keyword, "impressions"), entry.impressions, "count", SC, `Times Google showed the website for “${keyword}”`);
  }
  for (const pair of facts.pairs) {
    add(factKey("pair", pair.kind, "share"), pair.share, "percent", SC, `Share of the shared keywords' impressions, ${pair.kind} pairs`);
    add(factKey("pair", pair.kind, "keywords"), pair.keywords, "count", SC, `Shared keywords, ${pair.kind} pairs`);
  }
  if (facts.blog) {
    const blog = facts.blog;
    add("blog.share", blog.share, "percent", SC, "The blog's share of the clicks");
    add("blog.clicks", blog.clicks, "count", SC, "The blog's clicks");
    add("blog.position", blog.position, "position", SC, "The blog's average position");
    add("blog.posts", blog.posts, "count", SC, "Posts Google showed");
    if (facts.analytics) {
      add("blog.noSale", blog.noSale, "count", GA, `Posts with visits but no ${sale}`, ga);
      add("blog.visits", blog.visits, "count", GA, "Visits that started on a post", ga);
      add(`blog.${sale}`, blog.sales, "count", GA, `${sale} from visits that started on a post`, ga);
    }
    blog.sameGround.forEach((ground, at) => {
      add(factKey("blog", "ground", at + 1, "keywords"), ground.keywords, "count", SC, `Keywords both posts of pair ${at + 1} were shown for`);
      add(factKey("blog", "ground", at + 1, "impressions"), ground.impressions, "count", SC, `Impressions of those keywords, pair ${at + 1}`);
    });
  }
  add("filters.pages", facts.filters.pages, "count", SC, "Filtered and option pages Google showed");
  add("filters.clicks", facts.filters.clicks, "count", SC, "Their clicks");
  add("filters.impressions", facts.filters.impressions, "count", SC, "Their impressions");
  for (const kind of facts.filters.kinds) add(factKey("filters", "kind", kind.name, "pages"), kind.pages, "count", SC, `Pages whose link ends in “${kind.name}”`);
  for (const page of facts.pages) {
    if (pages && !pages.has(page.path)) continue;
    const key = (...parts: string[]) => factKey("page", page.path, ...parts);
    add(key("clicks"), page.clicks, "count", SC, `${page.name}: clicks`);
    add(key("impressions"), page.impressions, "count", SC, `${page.name}: impressions`);
    add(key("position"), page.position, "position", SC, `${page.name}: average position`);
    add(key("recent"), page.recent, "count", SC, `${page.name}: clicks in the last 3 months`, recent);
    add(key("before"), page.before, "count", SC, `${page.name}: clicks in the 3 months before`, before);
    if (facts.analytics) {
      add(key("visits"), page.visits, "count", GA, `${page.name}: visits that started on it`, ga);
      add(key(sale), page.sales, "count", GA, `${page.name}: ${sale} from visits that started on it`, ga);
      if (page.worth > 0) out.push({ key: key("worth"), ...money(page.worth), source: GA, label: `${page.name}: what they were worth`, ...ga });
    }
    if (page.keyword) {
      add(key("keyword", "searches"), page.searches, "count", SC, `Searches a month for its top keyword “${page.keyword}”`);
      add(key("keyword", "position"), page.keywordPosition, "position", SC, `The website's average position for “${page.keyword}”`);
    }
    for (const entry of page.shares) add(key("share", entry.keyword), entry.share, "percent", SC, `${page.name}: its share of “${entry.keyword}”'s impressions`);
  }
  return out;
}

const share = (part: number, whole: number) => (whole > 0 ? Math.round((1000 * part) / whole) / 10 : null);

// ---------------------------------------------------------------------------------------------------------------------
// The briefs

const STRUCTURE_RULES = [
  "You are the Site structure reviewer. You review how a website's pages are laid out, which of its pages share keywords on Google and what to change, page by page, as the best SEO agency would for a client.",
  "You give advice and research. Never say you changed a page or will change one: say what the client should do.",
  "Write in the client's own words for things: Classification for a group of pages, keyword, impressions, clicks, position.",
  "A share is filled in as \"18 in every 100\": put its key where those words go, as \"[[sec.door.share]] of your clicks\".",
  "Never criticise another agency, report or tool. Start with what works, then what to change.",
  "No em dashes. No comma before the \"and\" that ends a list. One idea a sentence, and most sentences under 15 words. A reading age of 12.",
  "Name every month and every span of dates the way the facts give them, never \"the month before\".",
  "Write a date in words, as the facts give it, such as 20 November 2025. Never write a date as numbers.",
  "Name a page by its name, as given in quote marks, never by its link.",
  "Never name the software that made the review. Talk about the pages, the keywords and Google.",
].join("\n");

export const SECTIONS_FORMAT = [
  "Reply with only JSON: {\"sections\": [ ... ]}, one for each part you are given, in the same order. Each:",
  "{\"id\": the part's id as given,",
  " \"closed\": one sentence of at most 12 words, the main thing found, shown when the part is closed,",
  " \"paragraphs\": two or three short paragraphs, each two or three sentences, saying what the figures show and why it matters}.",
].join("\n");

export const PAGES_FORMAT = [
  "Reply with only JSON: {\"pages\": [ ... ]}, one for every page you are given, in the same order. Each:",
  "{\"path\": the page's path exactly as given,",
  " \"label\": \"KEEP\" only when the page needs nothing, \"CHANGE\" when any of your steps changes the page, \"MERGE\" when it should join another page,",
  " \"found\": one to three sentences, what we found, naming its figures by their keys,",
  " \"do\": one to three short steps, each one thing a person can do}.",
  "Where Page decisions has a verdict on a page, weigh it, but your label always matches your own steps.",
].join("\n");

export const PLAN_FORMAT = [
  "Reply with only JSON:",
  "{\"steps\": up to fifteen, most at stake first, each {\"when\": \"FIRST\", \"NEXT\" or \"LATER\", \"title\": at most 8 words, \"sections\": the ids of the parts it's for, \"issue\": one or two sentences, \"pages\": the paths it changes (none for a rule that covers every page), \"tasks\": two to six short steps in order},",
  " \"first\": {\"says\": one or two sentences on what would help most, \"steps\": the three steps to do first, each {\"step\": its number in your list, from 1, \"words\": one sentence}},",
  " \"tidy\": four to eight rules that keep pages from sharing keywords as the client adds new ones, each one sentence}.",
].join("\n");

/** The reviewer's fixed rules and answers, as the agent's page shows them beside its brief (`insightBriefs.fixedRulesFor`). */
export const STRUCTURE_FIXED = [STRUCTURE_RULES, SECTIONS_FORMAT, PAGES_FORMAT, PLAN_FORMAT].join("\n\n");

/** The system words for one of the reviewer's writing steps: the team's ground rules, the review's own, the member's, the format. */
export function systemFor(format: string, instructions: string): string {
  return [GROUND_RULES, STRUCTURE_RULES, instructions.trim(), format].filter(Boolean).join("\n\n");
}

// ---------------------------------------------------------------------------------------------------------------------
// The checks

/** A figure as the review says it: a share as "18 in every 100", the rest as Insights says them. */
export function sayFact(fact: Pick<Fact, "value" | "unit" | "currency">): string {
  if (fact.unit !== "percent") return formatFact(fact);
  return fact.value > 0 && fact.value < 1 ? "under 1 in every 100" : `${Math.round(fact.value)} in every 100`;
}

/** `[[key]]` filled with each figure as the review says it, and the keys no figure answers. */
export function fillReview(text: string, facts: ReadonlyMap<string, Fact>): { text: string; missing: string[] } {
  const missing: string[] = [];
  const filled = text.replace(/\[\[([^\]]+)\]\]/g, (whole, name: string) => {
    const fact = facts.get(name.trim());
    if (!fact) { missing.push(name.trim()); return whole; }
    return sayFact(fact);
  });
  return { text: filled, missing };
}

/** A written line with its figures filled in and its faults: a typed number, a key not held, or a writing rule broken. */
export function checkLine(text: unknown, facts: ReadonlyMap<string, Fact>): { text: string | null; faults: string[] } {
  if (typeof text !== "string" || !text.trim()) return { text: null, faults: ["A line is empty."] };
  const faults: string[] = [];
  const typed = typedNumbers(text);
  if (typed.length > 0) faults.push(`“${text}” types ${typed.join(", ")}. Name each figure by its key.`);
  if (/\b\d{4}-\d{2}-\d{2}\b/.test(text)) faults.push(`“${text}” writes a date as numbers. Write it in words, such as 20 November 2025.`);
  // A page by its link, not its name: "`/handles/door-handles-on-backplate/brass-door-handles.html`" (the second More Handles review).
  if (/`|(^|\s)\/[\w-]+(\/[\w.-]+)+/.test(text.replace(/\[\[[^\]]+\]\]/g, " "))) faults.push(`“${text}” names a page by its link. Name it by its name, as given in quote marks.`);
  const filled = fillReview(text.trim(), facts);
  if (filled.missing.length > 0) faults.push(`“${text}” names keys not given: ${filled.missing.join(", ")}.`);
  for (const fault of writingFaults(filled.text)) faults.push(`“${filled.text}”: ${fault.fix}`);
  return { text: faults.length === 0 ? filled.text : null, faults };
}

function lines(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** The sections' words that pass, and the faults of those that don't. */
export function checkSections(answer: unknown, ids: readonly string[], facts: ReadonlyMap<string, Fact>): { words: SectionWords[]; faults: string[] } {
  const given = lines((answer as { sections?: unknown } | null)?.sections);
  const words: SectionWords[] = [];
  const faults: string[] = [];
  for (const id of ids) {
    const entry = given.find((item) => (item as { id?: unknown })?.id === id) as { closed?: unknown; paragraphs?: unknown } | undefined;
    if (!entry) { faults.push(`Part ${id} is missing.`); continue; }
    const closed = checkLine(entry.closed, facts);
    const paragraphs = lines(entry.paragraphs).map((paragraph) => checkLine(paragraph, facts));
    const these = [...closed.faults, ...paragraphs.flatMap((paragraph) => paragraph.faults)];
    if (paragraphs.length === 0) these.push(`Part ${id} has no paragraphs.`);
    if (these.length > 0) { faults.push(`Part ${id}: ${these.join(" ")}`); continue; }
    words.push({ id, closed: closed.text!, paragraphs: paragraphs.map((paragraph) => paragraph.text!) });
  }
  return { words, faults };
}

/** The pages' words that pass, and the faults of those that don't. */
export function checkPages(answer: unknown, paths: readonly string[], facts: ReadonlyMap<string, Fact>): { words: PageWords[]; faults: string[] } {
  const given = lines((answer as { pages?: unknown } | null)?.pages);
  const words: PageWords[] = [];
  const faults: string[] = [];
  for (const path of paths) {
    const entry = given.find((item) => (item as { path?: unknown })?.path === path) as { label?: unknown; found?: unknown; do?: unknown } | undefined;
    if (!entry) { faults.push(`Page ${path} is missing.`); continue; }
    const label = PAGE_LABELS.find((one) => one === entry.label);
    const found = checkLine(entry.found, facts);
    const steps = lines(entry.do).map((step) => checkLine(step, facts));
    const these = [...(label ? [] : [`Its label must be KEEP, CHANGE or MERGE.`]), ...found.faults, ...steps.flatMap((step) => step.faults)];
    if (steps.length === 0) these.push("It has no steps.");
    if (these.length > 0) { faults.push(`Page ${path}: ${these.join(" ")}`); continue; }
    words.push({ path, label: label!, found: found.text!, do: steps.map((step) => step.text!) });
  }
  return { words, faults };
}

/**
 * The plan as written: every step that passes, numbered again in order, with its searches worked out from its pages;
 * what to change first, keeping the steps it names that passed; and the rules that pass. A step or a line that breaks a
 * rule is left out and listed in `faults`, never the whole plan: the second More Handles review lost its plan to two
 * steps a little over the reading age (26 November 2026). `words` is null only when no step passes.
 */
export function checkPlan(answer: unknown, factsOf: StructureFacts, facts: ReadonlyMap<string, Fact>): { words: PlanWords | null; faults: string[] } {
  const given = (answer ?? {}) as { steps?: unknown; first?: { says?: unknown; steps?: unknown }; tidy?: unknown };
  const faults: string[] = [];
  const paths = new Set(factsOf.pages.map((page) => page.path));
  const ids = new Set<string>([...OWN_PARTS, ...factsOf.sections.map((section) => section.id)]);
  const steps: PlanWords["steps"] = [];
  /** Each step's number as written, against its number once the steps that failed are left out. */
  const renumbered = new Map<number, number>();
  lines(given.steps).slice(0, MOST_STEPS).forEach((raw, at) => {
    const entry = (raw ?? {}) as { when?: unknown; title?: unknown; sections?: unknown; issue?: unknown; pages?: unknown; tasks?: unknown };
    const when = STEP_WHENS.find((one) => one === entry.when);
    const title = checkLine(entry.title, facts);
    const issue = checkLine(entry.issue, facts);
    const tasks = lines(entry.tasks).map((task) => checkLine(task, facts));
    const pages = lines(entry.pages).filter((path): path is string => typeof path === "string");
    const sections = lines(entry.sections).filter((id): id is string => typeof id === "string");
    const these = [
      ...(when ? [] : ["Its when must be FIRST, NEXT or LATER."]), ...title.faults, ...issue.faults, ...tasks.flatMap((task) => task.faults),
      ...pages.filter((path) => !paths.has(path)).map((path) => `${path} isn't one of the pages given.`),
      ...sections.filter((id) => !ids.has(id)).map((id) => `${id} isn't one of the parts given.`),
    ];
    if (tasks.length === 0) these.push("It has no tasks.");
    if (these.length > 0) { faults.push(`Step ${at + 1}: ${these.join(" ")}`); return; }
    renumbered.set(at + 1, steps.length + 1);
    steps.push({ at: steps.length + 1, when: when!, title: title.text!, sections, issue: issue.text!, pages, tasks: tasks.map((task) => task.text!), searches: searchesOf(factsOf, pages) });
  });
  if (steps.length === 0) return { words: null, faults: [...faults, "The plan has no steps that pass."] };
  const kept = (checked: Array<{ text: string | null; faults: string[] }>, what: string) => checked.flatMap((line) => {
    if (line.text !== null) return [line.text];
    faults.push(`${what}: ${line.faults.join(" ")}`);
    return [];
  });
  const says = kept(lines(given.first?.says).map((line) => checkLine(line, facts)), "What to change first");
  const firstSteps = lines(given.first?.steps).slice(0, 3).flatMap((raw) => {
    const entry = (raw ?? {}) as { step?: unknown; words?: unknown };
    const step = typeof entry.step === "number" ? renumbered.get(entry.step) : undefined;
    const words = checkLine(entry.words, facts);
    if (step === undefined) { faults.push(`What to change first names step ${String(entry.step)}, which isn't in the plan.`); return []; }
    if (words.text === null) { faults.push(`What to change first: ${words.faults.join(" ")}`); return []; }
    return [{ step, words: words.text }];
  });
  const tidy = kept(lines(given.tidy).slice(0, MOST_TIDY).map((line) => checkLine(line, facts)), "Keeping your website tidy");
  return { words: { steps, first: { says, steps: firstSteps }, tidy }, faults };
}

/** A step's searches a month: its pages' top keywords and the keywords they share, each counted once. */
export function searchesOf(facts: StructureFacts, paths: readonly string[]): number | null {
  const byPath = new Map(facts.pages.map((page) => [page.path, page]));
  const counted = new Map<string, number>();
  for (const path of paths) {
    const page = byPath.get(path);
    if (!page) continue;
    if (page.keyword && page.searches !== null) counted.set(page.keyword, page.searches);
    for (const entry of page.shares) if (entry.searches !== null) counted.set(entry.keyword, entry.searches);
  }
  return counted.size > 0 ? [...counted.values()].reduce((sum, value) => sum + value, 0) : null;
}

// ---------------------------------------------------------------------------------------------------------------------
// What each step is given

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** A day as the review writes it: "20 November 2025". */
export function dayWords(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return year && month && date ? `${date} ${MONTHS[month - 1]} ${year}` : day;
}

const factLine = (fact: Fact) => `${fact.key} = ${sayFact(fact)}: ${fact.label}${fact.from && fact.to ? ` (${dayWords(fact.from)} to ${dayWords(fact.to)})` : ""}`;

/** The figures a prompt lists, each by its key, its value and what it counts: the writer reads the values and names the keys. */
export function factList(facts: readonly Fact[]): string {
  return facts.map(factLine).join("\n");
}

/** The prompt for the parts' words: the website's own parts, then each Classification's section. */
export function sectionsPrompt(host: string, facts: StructureFacts, keyed: readonly Fact[], ids: readonly string[]): string {
  const keywordLine = (entry: { keyword: string; pages: readonly string[] }) => `  “${entry.keyword}”, shown pages: ${entry.pages.join(", ") || "none named"}`;
  const parts = ids.map((id) => {
    if (id === "stands") return "stands: Where the website stands. Its clicks by page type, then by Classification, and its biggest keywords:\n" + facts.topKeywords.map(keywordLine).join("\n");
    if (id === "sharing") return "sharing: Keyword cannibalisation. Which kinds of pairs share the most keywords:\n" + facts.pairs.map((pair) => `  ${pair.kind}, for example “${pair.keyword}”`).join("\n");
    if (id === "gaps") return "gaps: Pages you could add. Keywords that add a choice to a keyword the website gets, where no page is made for it, Google splits it, or the page sits past position 10:\n" + facts.gaps.map((gap) => `  “${gap.keyword}” adds to “${gap.head}”, pages: ${gap.pages.join(", ") || "none"}`).join("\n");
    if (id === "blog") return `blog: The blog. Its share, its best posts and the posts that cover the same ground:\n${(facts.blog?.sameGround ?? []).map((ground, at) => `  pair ${at + 1}: ${ground.paths.join(" and ")}, for “${ground.keyword}”`).join("\n")}`;
    if (id === "filters") return `filters: Filtered and option pages. What's on the end of their links most: ${facts.filters.kinds.map((kind) => kind.name).join(", ")}`;
    if (id === "sells") return `sells: Which pages sell. The pages that sold most, best first: ${facts.sells.pages.join(", ")}`;
    const section = facts.sections.find((entry) => entry.id === id);
    if (!section) return `${id}: (not held)`;
    return `${id}: The ${section.id === OTHER_SECTION ? "smaller Classifications and pages with none" : `“${section.name}” Classification`}. Its biggest keywords:\n${section.keywords.map(keywordLine).join("\n")}`;
  });
  return [`Website: ${host}. The figures cover ${dayWords(facts.span.from)} to ${dayWords(facts.span.to)}.`, "The figures you may name:", factList(keyed), "", "The parts to write:", ...parts].join("\n");
}

/** The prompt for one batch of pages: each page's figures, the keywords it shares and Page decisions' verdict. */
export function pagesPrompt(host: string, pages: readonly PageFacts[], keyed: readonly Fact[], sectionName: string): string {
  const pageLines = pages.map((page) => [
    `${page.path}: “${page.name}”, a ${page.type.toLowerCase()} page`,
    page.keyword ? `  top keyword “${page.keyword}”` : "",
    ...page.shares.map((entry) => `  shares “${entry.keyword}” with ${entry.others.join(", ")}`),
    page.verdict ? `  Page decisions says ${page.verdict}` : "",
  ].filter(Boolean).join("\n"));
  return [`Website: ${host}. These pages are from ${sectionName}.`, "The figures you may name:", factList(keyed), "", "The pages:", ...pageLines].join("\n");
}

/** The prompt for the plan: every part's closed line and each page's label and first step. */
export function planPrompt(host: string, facts: StructureFacts, keyed: readonly Fact[], sections: readonly SectionWords[], pages: readonly PageWords[]): string {
  const names = new Map(facts.pages.map((page) => [page.path, page.name]));
  return [
    `Website: ${host}.`,
    "The figures you may name:", factList(keyed), "",
    "What each part found (its id first):", ...sections.map((section) => `${section.id}: ${section.closed}`), "",
    "Each page reviewed (its path, its label, its first step):",
    ...pages.map((page) => `${page.path} “${names.get(page.path) ?? page.path}”: ${page.label}. ${page.do[0] ?? ""}`),
  ].join("\n");
}
