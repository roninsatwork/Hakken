import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { listHold, myRivals, requireMySite, type SiteReader } from "./siteAccess";
import { AI_ENGINES, aiEngineValidator, answerPlace, type AiEngine } from "./seoAiEngines";
import { askedQuestions, bucketOf, citedPagesOf, QUESTIONS_FOR_CITED_PAGES, stepValidator, type Step } from "./siteFigures";
import { readNotCitedPages } from "./siteAiApps";
import { readAiPageDetail } from "./siteAiPageDetail";
import { citedSourcesOf } from "./siteAnswers";
import { appError } from "./utils/appError";
import { seenValidator } from "./utils/hakkenSees";
import { citedSees } from "./utils/sees/aiAnswers";

/**
 * Generative Search → Your pages and one of your pages (docs/plans/active/generative-search-four-pages-plan-2026-11-25.md,
 * F3 and F4; drawn as the boards "Your pages" and "One of your pages"): which of a website's pages AI assistants link
 * to, and which ChatGPT reads but doesn't link to. Visibility's Sources cited and Read but not cited, in one place.
 * Everything is read from what the collection saved; nothing is bought.
 */

type Reader = SiteReader;
type Site = Awaited<ReturnType<typeof requireMySite>>;

/** The most pages drawn on Your pages' chart at once. */
export const MOST_TICKED_PAGES = 10;
/** The most days of the list's day rows read for one website over the dates chosen, as Share of voice reads them. */
const DAY_ROWS_A_WEBSITE = 400;
/** The most questions and assistants one page's links are read from, and answers each, for its chart and its own page. */
const PAIRS_A_PAGE = 200;
/** The newest answers read for each question and assistant, for one page's own page here and on Insights → Pages. */
export const ANSWERS_A_PAIR = 60;

/** A page's path as the screens show it: "/door-handles.html", or "/" for the home page. */
function pathOf(page: string): string {
  if (page.startsWith("/")) return page;
  if (page === "") return "/";
  try {
    return new URL(page.includes("://") ? page : `https://${page}`).pathname || "/";
  } catch {
    const slash = page.indexOf("/");
    return slash < 0 ? "/" : page.slice(slash);
  }
}
const bareHost = (host: string) => host.toLowerCase().replace(/^www\./, "");
function hostOf(url: string): string {
  try {
    return bareHost(new URL(url).hostname);
  } catch {
    return bareHost(url.split("/")[0] ?? url);
  }
}

/**
 * Your pages' table and boxes (F3): every page of the website an answer linked to, from every assistant, as Sources
 * cited reads them (`citedPagesOf`), beside how often ChatGPT read it and then linked to it, as Read but not cited reads
 * them. A page ChatGPT read but nobody linked to is listed too.
 */
export const generativePages = moduleQuery({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites") },
  returns: v.object({
    rows: v.array(v.object({
      page: v.string(),
      url: v.string(),
      linked: v.number(),
      engines: v.array(aiEngineValidator),
      /** Times ChatGPT read it while writing an answer, and how many of those answers then linked to it. */
      read: v.number(),
      readLinked: v.number(),
    })),
    /** True when the list holds more questions than are read for linked pages (`QUESTIONS_FOR_CITED_PAGES`). */
    cut: v.boolean(),
    /** Who ChatGPT linked to most in the answers that read one of your pages. */
    beatsYou: v.union(v.null(), v.object({ host: v.string(), answers: v.number() })),
    /** What the eye sees, as Sources cited's box saw the same links (`citedSees`). */
    seen: seenValidator,
  }),
  handler: async (ctx, args) => await readGenerativePages(ctx, args.siteId),
});

export async function readGenerativePages(ctx: Reader, siteId: Id<"companyWebsites">) {
  const site = await requireMySite(ctx, siteId);
  const coverage = { cut: false };
  const [cited, read] = await Promise.all([
    citedPagesOf(ctx, site.website._id, listHold(site), site.place, QUESTIONS_FOR_CITED_PAGES, coverage),
    readNotCitedPages(ctx, { siteId }),
  ]);
  const rows = new Map<string, { page: string; url: string; linked: number; engines: AiEngine[]; read: number; readLinked: number }>();
  for (const page of cited) {
    const path = pathOf(page.page);
    const held = rows.get(path) ?? { page: path, url: page.url, linked: 0, engines: [], read: 0, readLinked: 0 };
    held.linked += page.times;
    held.engines = AI_ENGINES.filter((engine) => held.engines.includes(engine) || page.engines.includes(engine));
    rows.set(path, held);
  }
  for (const page of read.rows.filter((row) => row.whose === "YOURS")) {
    const path = pathOf(page.url);
    const held = rows.get(path) ?? { page: path, url: page.url, linked: 0, engines: [], read: 0, readLinked: 0 };
    held.read += page.read;
    held.readLinked += page.cited;
    rows.set(path, held);
  }
  return {
    rows: [...rows.values()].sort((left, right) => right.linked - left.linked || right.read - left.read || left.page.localeCompare(right.page)),
    cut: coverage.cut,
    beatsYou: read.beatsYou,
    seen: citedSees(cited),
  };
}

const sharesValidator = v.object({
  /** The assistants that answered in the dates, in the app's order. Each count list follows this order. */
  engines: v.array(aiEngineValidator),
  steps: v.array(v.object({ day: v.string(), lastDay: v.string() })),
  /** At each step, for each assistant: links to your pages, to your rivals' pages, and every link the answers gave. */
  you: v.array(v.array(v.number())),
  rivals: v.array(v.array(v.number())),
  links: v.array(v.array(v.number())),
});

/**
 * Your pages' chart with nothing ticked (F3): at each step of the dates, the links each assistant gave to your pages,
 * to your rivals' pages and to any website, from the list's day rows (`siteListAiDays`), as Share of voice reads
 * names. The page works each share out: other websites' are the links that went to neither.
 */
export const generativeLinks = moduleQuery({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites"), from: v.string(), to: v.string(), step: stepValidator },
  returns: sharesValidator,
  handler: async (ctx, args) => await readGenerativeLinks(ctx, args),
});

export async function readGenerativeLinks(ctx: Reader, args: { siteId: Id<"companyWebsites">; from: string; to: string; step: Step }) {
  const site = await requireMySite(ctx, args.siteId);
  const holdId = listHold(site);
  if (!holdId) return { engines: [], steps: [], you: [], rivals: [], links: [] };
  const rivals = await myRivals(ctx, site);
  const read = async (websiteId: Id<"websites">) => await ctx.db
    .query("siteListAiDays")
    .withIndex("by_hold_site_day", (q) => q.eq("companyWebsiteId", holdId).eq("locationCode", site.place).eq("websiteId", websiteId).gte("day", args.from).lte("day", args.to))
    .take(DAY_ROWS_A_WEBSITE);
  const [own, ...theirs] = await Promise.all([read(site.website._id), ...rivals.map((rival) => read(rival.website._id))]);
  // Your own rows say which days were checked, and by which assistants.
  const checked = new Map<string, string>();
  const answered = new Set<AiEngine>();
  for (const row of own) {
    const asked = row.ai.filter((entry) => entry.asked > 0);
    if (asked.length === 0) continue;
    const key = bucketOf(row.day, args.step);
    if (!checked.has(key) || row.day > (checked.get(key) ?? "")) checked.set(key, row.day);
    for (const entry of asked) answered.add(entry.engine);
  }
  const engines = AI_ENGINES.filter((engine) => answered.has(engine));
  const steps = [...checked.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([day, lastDay]) => ({ day, lastDay }));
  const stepAt = new Map(steps.map((step, at) => [step.day, at]));
  const empty = () => steps.map(() => engines.map(() => 0));
  const you = empty();
  const links = empty();
  const rivalLinks = empty();
  const add = (into: number[][], rows: typeof own, field: "linked" | "links") => {
    for (const row of rows) {
      const at = stepAt.get(bucketOf(row.day, args.step));
      if (at === undefined) continue;
      for (const entry of row.ai) {
        const which = engines.indexOf(entry.engine);
        if (which >= 0) into[at][which] += entry[field] ?? 0;
      }
    }
  };
  add(you, own, "linked");
  add(links, own, "links");
  for (const rows of theirs) add(rivalLinks, rows, "linked");
  return { engines, steps, you, rivals: rivalLinks, links };
}

/**
 * Where a page's links come from: each of the company's own questions, and each assistant it asks it of, that ever
 * linked to the page (`siteCitedPages`). The answers are shared, so a question another company tracks about the same
 * website is never this company's to see or count (D17). Its questions are the ones Your pages counts the page's links
 * from (`askedQuestions`, read through its hold as `holdLists.ts` requires), and only they are read, so another
 * company's never use up the rows read for a page. Until 16 December 2026 this kept every question that ever linked
 * to the page, whoever tracked it, and a page's screen listed their words (Anthony: "We need to fix this").
 */
async function pairsOf(ctx: Reader, site: Site, path: string) {
  const asked = await askedQuestions(ctx, listHold(site), site.place, QUESTIONS_FOR_CITED_PAGES);
  if (asked.length === 0) return [];
  const wanted = new Set(asked.map((pair) => `${pair.engine} ${pair.locationCode} ${pair.prompt}`));
  const prompts = [...new Set(asked.map((pair) => pair.prompt))];
  const forms = [path, path === "/" ? "" : path.replace(/\/$/, ""), `${path.replace(/\/$/, "")}/`];
  const seen = new Map<string, { prompt: string; engine: AiEngine; locationCode: number }>();
  for (const form of [...new Set(forms)]) {
    const rows = await ctx.db
      .query("siteCitedPages")
      .withIndex("by_site_page", (q) => q.eq("websiteId", site.website._id).eq("page", form))
      .filter((q) => q.or(...prompts.map((prompt) => q.eq(q.field("prompt"), prompt))))
      .take(PAIRS_A_PAGE);
    for (const row of rows) {
      const key = `${row.engine} ${row.locationCode} ${row.prompt}`;
      if (wanted.has(key)) seen.set(key, { prompt: row.prompt, engine: row.engine, locationCode: row.locationCode });
    }
  }
  return [...seen.values()];
}

/** Whether one of an answer's links points at this website's page. */
const linksTo = (sources: readonly string[], host: string, path: string) => sources.some((url) => {
  const urlHost = hostOf(url);
  return (urlHost === host || urlHost.endsWith(`.${host}`)) && pathOf(url).replace(/\/$/, "") === path.replace(/\/$/, "");
});

/**
 * Your pages' chart with pages ticked (F3): for each page ticked, the links each assistant gave it at each step of the
 * dates. Read from the answers to the questions that ever linked to it, up to `MOST_TICKED_PAGES` pages.
 */
export const generativePageLinks = moduleQuery({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites"), from: v.string(), to: v.string(), step: stepValidator, pages: v.array(v.string()) },
  returns: v.object({
    engines: v.array(aiEngineValidator),
    steps: v.array(v.object({ day: v.string(), lastDay: v.string() })),
    /** For each page ticked, in the order asked: at each step, the links from each assistant. */
    pages: v.array(v.object({ page: v.string(), links: v.array(v.array(v.number())) })),
  }),
  handler: async (ctx, args) => {
    if (args.pages.length > MOST_TICKED_PAGES) throw appError("INVALID_INPUT", `Up to ${MOST_TICKED_PAGES} pages can be drawn on the chart at once.`);
    const site = await requireMySite(ctx, args.siteId);
    const host = bareHost(site.website.host);
    const shares = await readGenerativeLinks(ctx, args);
    const stepAt = new Map(shares.steps.map((step, at) => [step.day, at]));
    const pages = [];
    for (const page of args.pages) {
      const links = shares.steps.map(() => shares.engines.map(() => 0));
      for (const pair of await pairsOf(ctx, site, pathOf(page))) {
        const which = shares.engines.indexOf(pair.engine);
        if (which < 0 || pair.locationCode !== answerPlace(pair.engine, site.place)) continue;
        const answers = await ctx.db
          .query("aiAnswers")
          .withIndex("by_question", (q) => q.eq("prompt", pair.prompt).eq("engine", pair.engine).eq("locationCode", pair.locationCode).gte("day", args.from).lte("day", args.to))
          .take(ANSWERS_A_PAIR);
        for (const answer of answers) {
          const at = stepAt.get(bucketOf(answer.day, args.step));
          if (at === undefined) continue;
          if (linksTo(await citedSourcesOf(ctx, answer.pullId), host, pathOf(page))) links[at][which] += 1;
        }
      }
      pages.push({ page: pathOf(page), links });
    }
    return { engines: shares.engines, steps: shares.steps, pages };
  },
});

/**
 * One of your pages (F4): every answer that linked to it, from the questions that ever did, and every answer ChatGPT
 * wrote after reading it, with the pages it linked to in its place (as Visibility's one page reads them,
 * `readAiPageDetail`). Null for a page no answer has linked to or read.
 */
export const generativePage = moduleQuery({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites"), page: v.string() },
  returns: v.union(v.null(), v.object({
    page: v.string(),
    url: v.string(),
    answers: v.array(v.object({ prompt: v.string(), engine: aiEngineValidator, day: v.string(), linked: v.boolean() })),
    instead: v.array(v.object({ url: v.string(), host: v.string(), whose: v.union(v.literal("YOURS"), v.literal("RIVAL"), v.literal("OTHER")), times: v.number() })),
    /** The ChatGPT answers that read it, and how many of those then linked to it: its own reads, not every ChatGPT link. */
    read: v.number(),
    readLinked: v.number(),
    /** What the eye sees, as Visibility's one page saw ChatGPT's reads of it. */
    seen: seenValidator,
  })),
  handler: async (ctx, args) => {
    const site = await requireMySite(ctx, args.siteId);
    const path = pathOf(args.page);
    const host = bareHost(site.website.host);
    const url = `https://${site.website.host}${path}`;
    const answers: Array<{ prompt: string; engine: AiEngine; day: string; linked: boolean }> = [];
    for (const pair of await pairsOf(ctx, site, path)) {
      if (pair.locationCode !== answerPlace(pair.engine, site.place)) continue;
      const read = await ctx.db
        .query("aiAnswers")
        .withIndex("by_question", (q) => q.eq("prompt", pair.prompt).eq("engine", pair.engine).eq("locationCode", pair.locationCode))
        .order("desc")
        .take(ANSWERS_A_PAIR);
      for (const answer of read) {
        if (linksTo(await citedSourcesOf(ctx, answer.pullId), host, path)) answers.push({ prompt: pair.prompt, engine: pair.engine, day: answer.day, linked: true });
      }
    }
    // ChatGPT's reads of it, and what it linked to instead.
    const chatgpt = await readAiPageDetail(ctx, { siteId: args.siteId, url });
    for (const answer of chatgpt.answers) {
      if (answer.cited && answers.some((row) => row.engine === "chatgpt" && row.prompt === answer.question && row.day === answer.day)) continue;
      answers.push({ prompt: answer.question, engine: "chatgpt", day: answer.day, linked: answer.cited });
    }
    if (answers.length === 0) return null;
    answers.sort((left, right) => right.day.localeCompare(left.day) || AI_ENGINES.indexOf(left.engine) - AI_ENGINES.indexOf(right.engine) || left.prompt.localeCompare(right.prompt));
    return {
      page: path,
      url,
      answers,
      instead: chatgpt.instead.map((row) => ({ url: row.url, host: row.host, whose: row.whose, times: row.times })),
      read: chatgpt.read,
      readLinked: chatgpt.cited,
      seen: chatgpt.seen,
    };
  },
});
