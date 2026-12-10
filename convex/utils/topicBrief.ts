import { barePage } from "./topicOwnPages";
import type { Candidates, Findings, Question, TopicFindings } from "./topicFindings";
import type { PageKind, ToWrite } from "./topicTeamAdvice";

/**
 * What the Topical Authority specialist and Ask Hakken are given for a key topic's What to do (stage 3 of
 * `docs/plans/active/what-to-do-plan-2026-12-10.md`): the short list code found (`topicFindings.ts`), each item in sentences
 * that are true as they stand, and the seven agreed points. The specialist chooses the steps from that list. It no longer
 * reads whole pages to find what another has, and never compares a home page.
 *
 * Free of Convex functions, so the run and the tests share one copy.
 */

const n = (value: number) => value.toLocaleString("en-GB");
const keywords = (count: number) => (count ? `${n(count)} ${count === 1 ? "keyword" : "keywords"}` : "none of them");
const hostOf = (address: string) => address.split("/")[0] ?? address;
const KIND_NAMES: Record<PageKind, string> = { EXAMPLES: "list of good examples", GUIDE: "guide", SERVICE: "page that sells the service" };

/** One thing on the short list. `facts`: sentences code wrote, the only figures the words may use. */
export type BriefItem = { id: string; name: string; kind: "BEHIND" | "COMPETING" | "MISSING" | "LEAVE" | "STRONG" | "ROOM"; ours: string | null; theirs: string | null; pageKind?: PageKind; facts: string[] };

/** A key topic's short list, the biggest first within each kind. */
export function briefItems(topic: TopicFindings): BriefItem[] {
  const items: BriefItem[] = [];
  if (topic.best) {
    const where = topic.ahead ? "ahead of" : "behind";
    items.push({ id: "standing", name: `where you stand in ${topic.name}`, kind: "STRONG", ours: null, theirs: null, facts: [`You're in Google's top 10 for ${n(topic.us)} different searches in ${topic.name}. The best tracked website, ${topic.best.host}, is there for ${n(topic.best.searches)}. So you're ${where} every tracked website here.`] });
  }
  if (topic.top) {
    const { keyword, volume, yours, theirs, page } = topic.top;
    items.push({ id: "best-search", name: keyword, kind: "STRONG", ours: page, theirs: null, facts: [`Your page ${page} is number ${yours} for "${keyword}", which is searched ${n(volume)} times a month. ${theirs ? `The best tracked website, ${theirs.host}, is number ${theirs.position}.` : "No tracked website ranks for it."}`] });
  }
  topic.leaveAlone.forEach((pair, at) => {
    const level = pair.us.top10 <= pair.them.top10;
    items.push({ id: `leave-${at + 1}`, name: pair.ours, kind: "LEAVE", ours: pair.ours, theirs: pair.theirs, facts: [level
      ? `Your page ${pair.ours} ranks for ${keywords(pair.us.ranked)} and ${pair.theirs} for ${keywords(pair.them.ranked)}. You're level, so leave it for now.`
      : `Your page ${pair.ours} is in Google's top 10 for ${keywords(pair.us.top10)}. ${pair.theirs}, the tracked website's page for the same thing, is there for ${keywords(pair.them.top10)}. Leave yours as it is.`] });
  });
  topic.competing.forEach((each, at) => {
    const [one, two] = each.pages;
    items.push({ id: `competing-${at + 1}`, name: `${one} and ${two}`, kind: "COMPETING", ours: one, theirs: null, facts: [each.because === "HEADING"
      ? `Your pages ${one} and ${two} have the same main heading, "${each.heading ?? ""}". Google has to choose between them.`
      : `Your pages ${one} and ${two} both rank for ${n(each.shared)} groups of near-identical searches. Google picks one for some and the other for the rest.`] });
  });
  topic.behind.forEach((subject, at) => {
    const others = subject.pages.filter((page) => page !== subject.ours);
    items.push({ id: `behind-${at + 1}`, name: subject.ours, kind: "BEHIND", ours: subject.ours, theirs: subject.theirs, facts: [
      `${subject.theirs} is in Google's top 10 for ${keywords(subject.them.top10)}. Your page for the same thing, ${subject.ours}, is there for ${keywords(subject.us.top10)}.`,
      ...(subject.us.pageTwo ? [`${n(subject.us.pageTwo)} more of your keywords are on Google's page two.`] : []),
      ...(others.length ? [`Your page ${others.join(" and ")} ranks for some of the same searches.`] : []),
      `Near-identical searches counted once, that's ${n(subject.missing)} searches a month they're in the top 10 for and you aren't.`,
      "Nothing saved shows why it's behind.",
    ] });
  });
  if (topic.room) {
    const { keyword, volume, yours, theirs, page } = topic.room;
    items.push({ id: "room", name: keyword, kind: "ROOM", ours: page, theirs: null, facts: [`Your page ${page} is number ${yours} for "${keyword}", which is searched ${n(volume)} times a month. ${theirs ? `The best tracked website, ${theirs.host}, is number ${theirs.position}, so none is ahead of you.` : "No tracked website ranks for it."}`] });
  }
  topic.missing.forEach((page, at) => {
    const { keyword, volume, theirs, yours } = page.backing;
    const kind = KIND_NAMES[page.kind];
    items.push({ id: `missing-${at + 1}`, name: keyword, kind: "MISSING", ours: null, theirs: page.theirs, pageKind: page.kind, facts: [
      `You have no page like ${page.theirs}, a ${kind}. It's in Google's top 10 for ${keywords(page.top10)}.`,
      `People search "${keyword}" ${n(volume)} times a month. ${hostOf(page.theirs)} is number ${theirs} and you ${yours === null ? "don't rank" : `are number ${yours}`}.`,
      ...(page.onlyOne ? [`It's the only ${kind} among your tracked websites in the top 10 for that search.`] : []),
    ] });
  });
  return items;
}

/** The main Topics page's short list: the three weakest, where to start, and the topics you're strong on. */
export function websiteItems(findings: Findings): BriefItem[] {
  const items: BriefItem[] = findings.weakest.map((subject, at) => ({
    id: `weakest-${at + 1}`, name: subject.ours, kind: "BEHIND" as const, ours: subject.ours, theirs: subject.theirs, facts: [
      `${findings.topics.find((topic) => topic.key === subject.topicKey)?.name ?? subject.topicKey}: ${subject.theirs} is in Google's top 10 for ${keywords(subject.them.top10)}. Your page ${subject.ours} is there for ${keywords(subject.us.top10)}.`,
      ...(subject.us.pageTwo ? [`${n(subject.us.pageTwo)} more of your keywords are on page two.`] : []),
      ...(subject.ours === findings.startHere ? ["Start here: it's the closest to page one."] : []),
    ],
  }));
  const strong = findings.topics.filter((topic) => topic.ahead);
  if (strong.length) items.push({ id: "strong", name: "what you're strong on", kind: "STRONG", ours: null, theirs: null, facts: [`You're ahead of every tracked website on ${strong.map((topic) => topic.name).join(", ").replace(/, ([^,]*)$/, " and $1")}.`, ...strong.flatMap((topic) => (topic.top && topic.top.yours === 1 ? [`You're number 1 for "${topic.top.keyword}", which is searched ${n(topic.top.volume)} times a month.`] : []))] });
  return items;
}

// ── The questions Jev answers ──────────────────────────────────────────────

/** Jev's yes, at this or over. */
export const LIKELY_YES = 0.5;

const QUESTION_WORDS: Record<Question["asks"], { asks: string; counts: string }> = {
  SAME_THING: {
    asks: "Does `text` show that the business's page and the tracked website's page sell the same service?",
    counts: "Their addresses, titles and the searches the tracked page ranks for count. A page for a narrower or a different service doesn't count, such as logo design beside UX design, or software consulting beside AI software.",
  },
  COULD_BUY: {
    asks: "Does `text` show that people who make this search could go on to hire or buy from the business?",
    counts: "Someone planning or choosing what the business sells counts, such as a law firm looking at law firm websites before it hires a web designer. Someone learning a skill, looking for a job or a tool, or reading about something the business doesn't sell doesn't count.",
  },
  SOLD: {
    asks: "Does `text` show that the business sells the service the tracked website's page sells?",
    counts: "One of its pages, or what it says it covers, must name the service or one plainly the same. A nearby service doesn't count, and nor does a platform it never names.",
  },
};

/** The yes or no check for a kind of question. */
export const questionCheck = (asks: Question["asks"]) => ({ key: asks, ...QUESTION_WORDS[asks] });

/** What Jev reads for one question: the pages and searches it's about, and what the business says it sells. */
export function questionText(candidates: Pick<Candidates, "pages" | "input">, question: Question, sells: string, ownPages: readonly string[]): string {
  const [host, ...rest] = question.theirs.split("/");
  const page = candidates.pages.get(`${candidates.input.hosts.indexOf(host ?? "")}|${barePage(`/${rest.join("/")}`)}`);
  const searches = [...page?.rows.values() ?? []].filter((row) => row.position <= 10).sort((a, b) => b.volume - a.volume || a.keyword.localeCompare(b.keyword)).slice(0, 12).map((row) => row.keyword);
  const titleOf = (address: string) => ownPages.find((each) => barePage(each.split(" | ")[0] ?? "") === barePage(address)) ?? address;
  return [
    `The business sells: ${sells}`,
    ...(question.ours ? [`The business's page: ${titleOf(question.ours)}`] : []),
    `The tracked website's page: ${question.theirs}`,
    `Searches it's in Google's top 10 for: ${searches.join(", ") || question.search}`,
    ...(question.asks === "SOLD" ? [`The business's pages:\n${ownPages.join("\n")}`] : []),
  ].join("\n");
}

// ── The specialist chooses ─────────────────────────────────────────────────

/** The seven points agreed with Anthony on 10 December 2026 (`docs/plans/active/what-to-do-brief-2026-12-10.md`), as the specialist is told them. */
export const SEVEN_POINTS = [
  "1. Say where the business stands, like for like. Each item compares pages that sell the same thing. Say where it's ahead. Where nothing saved shows why a page is behind, say \"we don't know why yet\" and give no step to change it.",
  "2. The weakest things it sells come first, and what's strong is said too.",
  "3. Cover the topic, don't copy a page. Leave out what the business doesn't sell. A page marked LEAVE is left alone. Promise no result.",
  "4. A new page is the kind that ranks: a list of examples, a guide or a page that sells. Say whose page shows it, and when it's the only one seen.",
  "5. Only what the business sells, from what it says it covers and its own pages. Never write \"if you offer\" or \"if you work with\".",
  "6. Never ask for prices, reviews, team members or hosting. Say a thing once.",
  "7. Three steps at most, the biggest first, people looking to hire above people reading. Where nothing is worth doing, say so.",
].join("\n");

export const CHOOSE_FORMAT = [
  "You're choosing What to do for one of a business's key topics. Code has already compared its pages with its tracked websites' pages that sell the same thing, and found the short list in `items`. Every figure is in their `facts`, and they're true as they stand.",
  "Follow these seven points, which the owner agreed:",
  SEVEN_POINTS,
  "Choose up to 3 items from `items` to make into steps, the most useful first, using the wiki's method. Only COMPETING, BEHIND, ROOM and MISSING items can be steps. A BEHIND item's facts say nothing shows why it's behind, so it becomes a step only where another item gives the reason, such as two of the business's pages competing.",
  "For each, say exactly what to do in one to three short sentences. For COMPETING, say which page keeps which job, and that the other links to it. For MISSING, say what the new page covers and which of `yourPages` it links to. Never ask for something `yourPages` already has.",
  "Reply with only JSON: {\"steps\": [{\"id\": the item's id, \"do\": \"…\", \"link\": an address from `yourPages`, copied exactly, or null}], \"none\": one sentence on why nothing more is worth doing, or null}",
].join("\n");

export const choosePrompt = (business: string, topic: string, covers: string, items: readonly BriefItem[], yourPages: readonly string[]): string => JSON.stringify({
  business, keyTopic: topic, covers,
  items: items.map(({ id, kind, pageKind, facts }) => ({ id, kind, ...(pageKind ? { pageKind: KIND_NAMES[pageKind] } : {}), facts })),
  yourPages,
}, null, 1);

/** Words that leave the owner to say whether they do it, when their own website says. */
const UNSURE = /\bif you(?:'re| are)?\b/i;
/** What the specialist chose, held to the items and pages it was given. */
export type Chosen = { id: string; todo: string; link: string | null };
export function readChoices(answer: unknown, items: readonly BriefItem[], yourPages: readonly string[]): { chosen: Chosen[]; none: string | null; left: string[] } {
  const rows = (answer as { steps?: unknown } | null)?.steps;
  const steps = new Set(items.filter((item) => item.kind !== "LEAVE" && item.kind !== "STRONG").map((item) => item.id));
  const pages = new Map(yourPages.map((each) => { const page = each.split(" | ")[0] ?? each; return [barePage(page), page]; }));
  const chosen: Chosen[] = [];
  const left: string[] = [];
  for (const row of Array.isArray(rows) ? rows as Record<string, unknown>[] : []) {
    const [id, todo, named] = [row?.id, row?.do, row?.link].map((value) => (typeof value === "string" ? value.trim() : "")) as [string, string, string];
    const link = named ? pages.get(barePage(named)) : null;
    if (!steps.has(id) || chosen.some((each) => each.id === id)) left.push(`${id || "A step"}: it isn't one of the items that can be a step.`);
    else if (!todo || UNSURE.test(todo)) left.push(`${id}: it said nothing plain to do.`);
    else if (link === undefined) left.push(`${id}: it named ${named}, which isn't one of your pages.`);
    else chosen.push({ id, todo, link });
  }
  const none = (answer as { none?: unknown } | null)?.none;
  return { chosen: chosen.slice(0, 3), none: typeof none === "string" && none.trim() ? none.trim() : null, left };
}

/** The chosen steps for Ask Hakken to word, each with only its own facts. */
export function toWrite(chosen: readonly Chosen[], items: readonly BriefItem[]): ToWrite[] {
  return chosen.flatMap(({ id, todo, link }) => {
    const item = items.find((each) => each.id === id);
    if (!item) return [];
    return [{
      id, thing: item.name, ours: item.ours, theirs: item.theirs ?? "", isNew: item.kind === "MISSING", facts: [...item.facts, ...(link ? [`Link it with ${link}.`] : [])],
      points: [{ lacks: "", todo, terms: [] }], ...(item.pageKind ? { kind: item.pageKind } : {}),
    }];
  });
}
