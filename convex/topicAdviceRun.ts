"use node";

import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, type ActionCtx } from "./_generated/server";
import type { PreparedDecisions } from "./decisionActions";
import { failureSummary } from "./roleRuns";
import type { StepAnswer } from "./topicAdvice";
import { readKeywords, readOwnPages } from "./topicBuildReads";
import { askPages, askSearches, askTexts, prepareStepJudge, stepJudgeOn, type StepJudgeRun } from "./topicStepJudge";
import { writePageChecks, type Line } from "./topicalAuthorityRun";
import { pageReadCostUsd } from "./utils/autoSetupAgent";
import { metadataText } from "./utils/pageMetadata";
import { BUSY_WAIT_MS, BUSY_WAITS, MOST_AGE } from "./utils/topicalAuthority";
import { bareHost, inReadBatches } from "./utils/topicMapBatches";
import { barePage, ownPageIndex } from "./utils/topicOwnPages";
import { triedFor, wordsOfPage, type CheckedKind, type PageCheck } from "./utils/topicPageChecks";
import { fitPageRead, pageFacts } from "./utils/topicPages";
import { offerAsks, pageAsks, pagesToRead, planFrom, searchAsks, searchKey, topicsAsked, tornAsks, whatToDo, type PageToRead, type SavedSteps, type StepAnswers, type StepWork } from "./utils/topicStepWork";
import { WHOLE_WEBSITE } from "./utils/topicCounts";
import { readingAge } from "./utils/writingRules";
import { fetchPage } from "./webScrapeActions";

/**
 * The end of the monthly build, after it has sorted its topics (`topicMapRun.ts`): What to do for each group of topics, worded by
 * code from the pages themselves (topical-authority-points-plan-2026-12-09.md; Anthony, 10 December 2026, of building Ronins'
 * steps into the monthly update: "Yes").
 *
 * Jev picks each topic's page and the searches that belong on it, which makes the steps. Each step's page is read whole, with the
 * page of the tracked website that does best, and Jev answers the specialist's checks on both. Only what theirs plainly has and
 * ours plainly hasn't is said. Pages are read again each month, as a page's words can change while its rankings don't.
 *
 * A Convex action stops at ten minutes, so `adviseStep` hands on to itself. Each answer and page is saved as it comes, and every
 * step works the rest out again from them (`utils/topicStepWork.ts`), so one begun again asks and buys nothing twice.
 *
 * A change to a website's key topics sorts its finished build again, and then this runs for it on its own, in a run of its own
 * (`topicAdvice.adviseAgain`). The build stays done throughout, so its map stays up, and a later sort's run takes over from it.
 */

/** A step starts nothing new after this: what's under way, 90 seconds at most, still ends well inside ten minutes. */
const ASK_FOR_MS = 5 * 60 * 1000;
/** When the specialist's answer must be in, if the checks are to be written in this step. */
const STEP_MS = 9 * 60 * 1000;
/** Questions asked before their answers are saved. */
const ASKS_A_ROUND = 24;
/** Pages read at once. */
const READS_AT_ONCE = 5;
/** Pages in a row the reader itself fails on before it's taken to be down. */
const READER_DOWN_AFTER = 10;
/** A page with fewer words than this wasn't read as people see it: a cookie notice, or one that needs a browser to fill it. */
export const LEAST_WORDS = 100;
/** The longest page Jev is asked about. The longest of the 159 tried was 39,000. A longer one isn't asked about in part. */
const TEXT_MOST = 100_000;

const resultValidator = v.object({ ok: v.boolean(), buildId: v.id("insightTopicBuilds"), why: v.optional(v.string()) });
type Result = { ok: boolean; buildId: Id<"insightTopicBuilds">; why?: string };

/** The build's own log, and its failure, as the topic steps have them. */
export function buildTools(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">, runId: Id<"agentRuns">, companyId: Id<"companies">, again = false) {
  const line: Line = async (heading, detail, failed = false) => {
    await ctx.runMutation(internal.roleRuns.logRunLine, { runId, companyId, heading, detail, failed });
  };
  const fail = async (why: string): Promise<Result> => {
    await line("Stopped", why, true);
    if (again) {
      await ctx.runMutation(internal.topicAdvice.finishAdviceInternal, { buildId, runId, status: "FAILED", summary: why, saves: [] });
      return { ok: false, buildId, why };
    }
    await ctx.runMutation(internal.topicMap.finishBuildInternal, { buildId, status: "FAILED", why });
    await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId, status: "FAILED", summary: why });
    return { ok: false, buildId, why };
  };
  return { line, fail };
}

type BuildState = { companyId: Id<"companies">; companyWebsiteId: Id<"companyWebsites">; month: string; runId: Id<"agentRuns"> };
type Site = { websiteId: Id<"websites">; host: string; name: string; origin: string };

/** How a part of the work ended: done, out of time, or nobody answering, so it's tried again after a wait. */
type Ended = "OK" | "MORE" | "WAIT";

type Pass = {
  ctx: ActionCtx;
  buildId: Id<"insightTopicBuilds">;
  state: BuildState;
  run: StepJudgeRun & { runId: Id<"agentRuns"> };
  prepared: PreparedDecisions;
  line: Line;
  begun: number;
  held: Map<string, StepAnswer>;
  /** The last wait is over: what still can't be had is done without. */
  giveUp: boolean;
  /** Something has been asked or read in this step. */
  worked: boolean;
};

/** A step always does some work before it hands on, however long its reading took, so the build always ends. */
const outOfTime = (pass: Pass) => pass.worked && Date.now() - pass.begun >= ASK_FOR_MS;
const heldKey = (kind: StepAnswer["kind"], key: string) => `${kind}::${key}`;

async function readAnswers(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">): Promise<Map<string, StepAnswer>> {
  const held = new Map<string, StepAnswer>();
  for (let cursor: string | null = null, done = false; !done;) {
    const page: { rows: StepAnswer[]; cursor: string; done: boolean } = await ctx.runQuery(internal.topicAdvice.stepAnswersInternal, { buildId, cursor });
    for (const row of page.rows) held.set(heldKey(row.kind, row.key), row);
    cursor = page.cursor;
    done = page.done;
  }
  return held;
}

/**
 * Every question of one kind with no answer saved, a round at a time, each round saved before the next. An answer of undefined is
 * one Jev couldn't be reached for: it's left for after a wait, or given up on once the waits are over.
 */
async function answerAll<A extends { key: string }>(pass: Pass, kind: StepAnswer["kind"], what: string, asks: readonly A[], ask: (round: A[]) => Promise<{ key: string; answer: Pick<StepAnswer, "said" | "yes"> | undefined }[]>): Promise<Ended> {
  const open = [...new Map(asks.map((each) => [each.key, each])).values()].filter((each) => !pass.held.has(heldKey(kind, each.key)));
  if (!open.length) return "OK";
  const save = async (answers: StepAnswer[]) => {
    if (!answers.length) return;
    await pass.ctx.runMutation(internal.topicAdvice.saveStepAnswersInternal, { buildId: pass.buildId, answers });
    for (const answer of answers) pass.held.set(heldKey(kind, answer.key), answer);
  };
  let answered = 0;
  let lost = 0;
  for (let at = 0; at < open.length; at += ASKS_A_ROUND) {
    if (outOfTime(pass)) {
      await pass.line(what, `${answered} answered in this step. ${open.length - at} still to ask.`);
      return "MORE";
    }
    const round = open.slice(at, at + ASKS_A_ROUND);
    pass.worked = true;
    const got = await ask(round);
    await save(got.flatMap(({ key, answer }) => (answer ? [{ kind, key, ...answer }] : [])));
    const missed = got.filter((each) => !each.answer).length;
    answered += got.length - missed;
    lost += missed;
    // Nobody answering at all: the rest wait too, rather than each running out its time.
    if (missed === round.length) { lost += open.length - at - round.length; break; }
  }
  if (lost && !pass.giveUp) {
    await pass.line(what, `${answered} answered. Jev couldn't be reached for ${lost}.`, true);
    return "WAIT";
  }
  if (lost) await save(open.filter((each) => !pass.held.has(heldKey(kind, each.key))).map((each) => ({ kind, key: each.key })));
  await pass.line(what, `${answered} answered.${lost ? ` Jev couldn't be reached for ${lost}, so they're done without.` : ""}`, lost > 0);
  return "OK";
}

/** The steps, once Jev has picked each topic's page and the searches that belong on it. Switched off, code's own rules pick. */
async function planned(pass: Pass, work: StepWork): Promise<{ ended: Exclude<Ended, "OK"> } | { ended: "OK"; plan: ReturnType<typeof planFrom> }> {
  const { ctx, run, prepared, held } = pass;
  const on = stepJudgeOn(prepared);
  const answers: StepAnswers = {
    pageOf: (topicKey) => held.get(heldKey("PAGE", topicKey))?.said ?? null,
    likelyOf: (topicKey, page, search) => held.get(heldKey("SEARCH", searchKey(topicKey, page, search)))?.yes?.[0]?.value ?? null,
  };
  if (on.pages) {
    const ended = await answerAll(pass, "PAGE", "Asked Jev which page each topic is for", pageAsks(work), async (round) => (await askPages(ctx, run, prepared, round)).map(({ key, said }) => ({ key, answer: said === undefined ? undefined : said ? { said } : {} })));
    if (ended !== "OK") return { ended };
  }
  if (on.searches) {
    // The second list needs the first's answers: it's only for groups they left with no step.
    for (const [what, asksOf] of [["Asked Jev which searches belong on each page", searchAsks], ["Asked Jev again for groups with no step", tornAsks]] as const) {
      const ended = await answerAll(pass, "SEARCH", what, asksOf(work, answers), async (round) => (await askSearches(ctx, run, prepared, round)).map(({ key, likely }) => ({ key, answer: likely === undefined ? undefined : likely === null ? {} : { yes: [{ key: "belongs", value: likely }] } })));
      if (ended !== "OK") return { ended };
    }
  }
  return { ended: "OK", plan: planFrom(work, answers) };
}

/** Kept with a build's answers once its checks couldn't be written, so a later step doesn't pay to try again. */
const NO_NEW_CHECKS = "no-new-checks";

/** The checks for the website's kind, written again where what teaches the specialist has changed. The last list, or the tried ones, where they can't be. */
async function checksFor(pass: Pass, kind: CheckedKind, host: string): Promise<{ ended: Exclude<Ended, "OK"> } | { ended: "OK"; checks: readonly PageCheck[] }> {
  const { ctx, state, line } = pass;
  const held = await ctx.runQuery(internal.topicAdvice.pageChecksInternal, { kind });
  if (held.checks && !held.changed) return { ended: "OK", checks: held.checks };
  if (pass.held.has(heldKey("TEXT", NO_NEW_CHECKS))) return { ended: "OK", checks: held.checks ?? triedFor(kind) };
  const member = await ctx.runQuery(internal.topicalAuthority.specialistInternal, {});
  const written = member ? await writePageChecks(ctx, { runId: pass.run.runId, companyId: state.companyId, host }, member, kind, line, pass.begun + STEP_MS) : { checks: null };
  if (written.checks) {
    await ctx.runMutation(internal.topicAdvice.savePageChecksInternal, { kind, checks: written.checks, taught: held.taught });
    return { ended: "OK", checks: written.checks };
  }
  if ("late" in written && written.late) return { ended: "MORE" };
  if ("busy" in written && written.busy && !pass.giveUp) return { ended: "WAIT" };
  const checks = held.checks ?? triedFor(kind);
  const failed: StepAnswer = { kind: "TEXT", key: NO_NEW_CHECKS };
  await ctx.runMutation(internal.topicAdvice.saveStepAnswersInternal, { buildId: pass.buildId, answers: [failed] });
  pass.held.set(heldKey("TEXT", NO_NEW_CHECKS), failed);
  await line("The checks used", held.checks ? "The last list written." : checks.length ? `Only the ${checks.length} tried on real pages.` : "None, so no page is read and each step is only to be checked.", true);
  return { ended: "OK", checks };
}

type Wanted = PageToRead & { url: string };
type PageText = { url: string; landedUrl: string; read: boolean; words: number; text: string; cut: boolean };

/** Why a page that was fetched isn't the page asked for, or null: an error page, or one sent on to another website or its home page. */
function notThePage(url: string, landedUrl: string, code: number | null): string | null {
  if (code !== null && code >= 400) return `The page answered ${code}.`;
  try {
    const [from, to] = [new URL(url), new URL(landedUrl)];
    if (bareHost(from.hostname) !== bareHost(to.hostname)) return "It sends people on to another website.";
    return barePage(to.pathname) === "/" && barePage(from.pathname) !== "/" ? "It sends people on to the home page." : null;
  } catch {
    return "It landed on an address that isn't one.";
  }
}

export const movedOn = (page: string, landedUrl: string): boolean => {
  try {
    return barePage(new URL(landedUrl).pathname) !== barePage(page);
  } catch {
    return true;
  }
};

/** The reader turning everything away: its key, its credit or too many at once. No other page would be read either. */
const READER_STOPPED = new Set([401, 402, 429]);

/**
 * One page read and saved. "NOT_YET" where the reader failed and not the page: a lost connection, its own error or no answer in
 * time. "STOPPED" where it's turning everything away. Neither is saved, as every company's builds share what is.
 */
export async function readPage(ctx: ActionCtx, url: string, month: string): Promise<"READ" | "FAILED" | "NOT_YET" | "STOPPED"> {
  const page = await fetchPage({ url, mainContentOnly: true, withStructuredData: true });
  const host = bareHost(new URL(url).hostname);
  const failed = async (why: string) => {
    await ctx.runMutation(internal.topicPages.savePageReadInternal, { read: { url, landedUrl: url, host, month, status: "FAILED", why, words: 0, headings: [], links: [], figures: 0, author: false, dates: [], updated: [], faq: false, text: "" } });
    return "FAILED" as const;
  };
  if (page.status === "error") {
    if (page.reason === "refused" && READER_STOPPED.has(page.httpStatus ?? 0)) return "STOPPED";
    if (page.reason === "failed" || page.reason === "timeout" || (page.reason === "refused" && (page.httpStatus === 408 || (page.httpStatus ?? 0) >= 500))) return "NOT_YET";
    return await failed(page.reason === "refused" && page.httpStatus ? `The reader answered ${page.httpStatus}.` : `It couldn't be read (${page.reason}).`);
  }
  const landedUrl = metadataText(page.metadata, "url", "sourceURL") ?? url;
  const code = Number(page.metadata.statusCode);
  const wrong = notThePage(url, landedUrl, Number.isFinite(code) && code > 0 ? code : null);
  if (wrong) return await failed(wrong);
  const facts = pageFacts(page.markdown, landedUrl, metadataText(page.metadata, "title", "ogTitle") ?? null, page.structuredData ?? []);
  const { title, ...rest } = facts;
  await ctx.runMutation(internal.topicPages.savePageReadInternal, { read: fitPageRead({ url, landedUrl, host, month, status: "READ" as const, ...(title ? { title } : {}), ...rest, text: page.markdown }) });
  return "READ";
}

/** Every page the steps need, read once this month for every company, and the words of those read whole. */
async function readPages(pass: Pass, wanted: readonly Wanted[]): Promise<{ ended: Exclude<Ended, "OK"> } | { ended: "OK"; texts: Map<string, string> }> {
  const { ctx, state, line, run } = pass;
  const savedOf = async () => new Map((await inReadBatches(wanted.map((page) => page.url), async (urls): Promise<{ rows: PageText[]; checked: number }> => await ctx.runQuery(internal.topicPages.pageReadsInternal, { urls, month: state.month }))).map((row) => [row.url, row]));
  let saved = await savedOf();
  const open = wanted.filter((page) => !saved.has(page.url));
  let read = 0;
  let failed = 0;
  let stopped: "TIME" | "BUSY" | "SPENT" | "NO_KEY" | null = open.length && !process.env.FIRECRAWL_API_KEY ? "NO_KEY" : null;
  // One the reader failed on goes to the end for one more try, so a page it can't manage never keeps the rest from being read.
  const queue = open.map((page) => ({ page, again: false }));
  let badInARow = 0;
  while (queue.length && !stopped) {
    if (outOfTime(pass)) { stopped = "TIME"; break; }
    if ((await ctx.runQuery(internal.roleRuns.runSpendLeft, { runId: run.runId })).limitReached) { stopped = "SPENT"; break; }
    pass.worked = true;
    const batch = queue.splice(0, READS_AT_ONCE);
    const got = await Promise.all(batch.map(({ page }) => readPage(ctx, page.url, state.month)));
    batch.forEach(({ page, again }, at) => { if (got[at] === "NOT_YET" && !again) queue.push({ page, again: true }); });
    const paid = got.filter((each) => each === "READ" || each === "FAILED").length;
    read += got.filter((each) => each === "READ").length;
    failed += got.filter((each) => each === "FAILED").length;
    // Recorded as they're read, so a step cut off has still said what it spent.
    if (paid) await ctx.runMutation(internal.roleRuns.recordRunServiceCall, { runId: run.runId, providerKey: "firecrawl", actionContext: `Read ${paid} pages for What to do`, costUsd: paid * pageReadCostUsd() });
    badInARow = paid ? 0 : badInARow + got.length;
    if (got.includes("STOPPED") || badInARow >= READER_DOWN_AFTER) stopped = "BUSY";
  }
  if (open.length) {
    const left = open.length - read - failed;
    const why = { TIME: "still to read", BUSY: "not read, as the page reader is down, too busy or out of credit", SPENT: "not read, as the run reached its spend limit", NO_KEY: "not read, as no page reader is set up" };
    await line("Read the pages", `${read} read and ${failed} that couldn't be. ${wanted.length - open.length} were read this month already.${left ? ` ${left} ${stopped ? why[stopped] : "not read, as the reader failed on them twice"}.` : ""}`, left > 0 && stopped !== "TIME");
    if (stopped === "TIME") return { ended: "MORE" };
    if (stopped === "BUSY" && !pass.giveUp) return { ended: "WAIT" };
    saved = await savedOf();
  }
  const texts = new Map<string, string>();
  for (const page of wanted) {
    const row = saved.get(page.url);
    // One of ours that sends people on to another is that other page's words, so nothing is said of it.
    const text = row?.read && !row.cut && row.words >= LEAST_WORDS && !(page.ours && movedOn(page.page, row.landedUrl)) ? wordsOfPage(row.text) : "";
    if (text && text.length <= TEXT_MOST) texts.set(page.id, text);
  }
  const unread = wanted.filter((page) => !texts.has(page.id));
  if (unread.length) await line("Pages done without", `${unread.length} couldn't be read whole, so nothing is said of what they have: ${unread.slice(0, 10).map((page) => page.id).join(", ")}${unread.length > 10 ? " and more" : ""}.`, true);
  return { ended: "OK", texts };
}

/** Each group's What to do, from everything asked and read, or why it isn't ready yet. */
async function stepsFor(pass: Pass): Promise<{ ended: Exclude<Ended, "OK"> } | { ended: "OK"; saves: SavedSteps[] }> {
  const { ctx, buildId, state, run, prepared, line, held } = pass;
  const inputs = await ctx.runQuery(internal.topicAdvice.stepInputsInternal, { buildId });
  const states = await ctx.runQuery(internal.topicAdvice.groupAdviceStateInternal, { buildId });
  const [own] = inputs?.sites ?? [];
  if (!inputs || !own || !states.length) return { ended: "OK", saves: [] };
  const gone = new Set(inputs.gone);
  const ownPages = (await readOwnPages(ctx, state.companyWebsiteId)).filter((page) => !gone.has(page.page));
  const groups = states.map(({ groupKey, facts, section }) => ({ key: groupKey, facts, section }));
  const { asked, past } = topicsAsked(groups);
  const missed = await inReadBatches(asked.map(({ topic }) => topic.key), async (topicKeys): Promise<{ rows: { topicKey: string; searches: string[] }[]; checked: number }> => await ctx.runQuery(internal.topicAdvice.missedSearchesInternal, { buildId, topicKeys }));
  const work: StepWork = { groups, index: ownPageIndex(ownPages), keywords: await readKeywords(ctx, buildId), missed: new Map(missed.map((each) => [each.topicKey, each.searches])), business: { address: own.host, does: inputs.does } };
  if (past && !held.size) await line("Topics past the limit", `${asked.length} topics are asked about, the most missed of each group first. ${past} more get no step.`);

  const steps = await planned(pass, work);
  if (steps.ended !== "OK") return steps;
  const { plan } = steps;
  const on = stepJudgeOn(prepared);
  const listed = on.checks && pagesToRead(own.host, plan).length ? await checksFor(pass, work.index.shop ? "SHOP" : "SERVICE", own.host) : { ended: "OK" as const, checks: [] };
  if (listed.ended !== "OK") return listed;
  const { checks } = listed;
  const siteOf = new Map<string, Site>(inputs.sites.map((site) => [site.host, site]));
  const wanted = checks.length ? pagesToRead(own.host, plan).map((page) => ({ ...page, url: `${siteOf.get(page.host)?.origin ?? `https://${page.host}`}${page.page}` })) : [];
  const pages = await readPages(pass, wanted);
  if (pages.ended !== "OK") return pages;
  const textOf = (id: string) => pages.texts.get(id) ?? null;
  const nameOf = (host: string) => siteOf.get(host)?.name ?? host;
  const offerKey = (id: string, search: string) => `${id}::${search}`;
  if (checks.length) {
    const asks = [
      // An article is read, not bought from, so what a selling page should have isn't looked for on it.
      ...wanted.filter((page) => !page.article && textOf(page.id)).map((page) => ({ key: page.id, business: nameOf(page.host), text: textOf(page.id) as string })),
      ...offerAsks(own.host, plan, textOf).map(({ id, search }) => ({ key: offerKey(id, search), business: nameOf(own.host), text: textOf(id) as string, search })),
    ];
    const ended = await answerAll(pass, "TEXT", "Asked Jev what each page has", asks, async (round) => (await askTexts(ctx, run, prepared, checks, round)).map(({ key, yes }) => ({ key, answer: yes === undefined ? undefined : yes ? { yes: Object.entries(yes).map(([check, value]) => ({ key: check, value })) } : {} })));
    if (ended !== "OK") return { ended };
  }
  const ours = wanted.filter((page) => page.ours).map((page) => page.page);
  const links = new Map((await inReadBatches(ours, async (batch): Promise<{ rows: { page: string; links: number | null }[]; checked: number }> => await ctx.runQuery(internal.topicAdvice.linksToPagesInternal, { websiteId: own.websiteId, pages: batch }))).map((each) => [each.page, each.links]));
  const yesOf = (key: string) => held.get(heldKey("TEXT", key))?.yes ?? null;
  return { ended: "OK", saves: whatToDo(work, plan, {
    host: own.host, checks, textOf, ownPages,
    checkedOf: (id) => { const yes = yesOf(id); return yes ? Object.fromEntries(yes.map((each) => [each.key, each.value])) : null; },
    offersOf: (id, search) => yesOf(offerKey(id, search))?.[0]?.value ?? null,
    linksOf: (page) => links.get(page) ?? null,
  }) };
}

/** Lines over Hakken's reading age, with each search in quotes and each address counted as one word. */
const hardLines = (saves: readonly SavedSteps[]): string[] => saves.flatMap((save) => save.steps.flatMap((step) => [step.title, ...step.paragraphs]))
  .filter((text) => (readingAge(text.replace(/"[^"]*"/g, "it").replace(/\S*\/\S*|\S+\.[a-z]{2,}\b/g, "it")) ?? 0) > MOST_AGE);

/**
 * Each group's What to do, a few minutes a step, handing on to itself until it's done. While Jev, the AI or the page reader can't
 * be had, it waits and carries on where it stopped. After the last wait it does without, and the log says so.
 */
export const adviseStep = internalAction({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: resultValidator,
  handler: async (ctx, args): Promise<Result> => {
    const begun = Date.now();
    const { buildId } = args;
    const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId });
    // A finished build is only here to have What to do written again, in the run begun for it.
    const again = state?.status === "DONE";
    const runId = again ? state.advising : state?.status === "RUNNING" ? state.runId : null;
    if (!state || !runId) return { ok: false, buildId, why: "The build isn't running." };
    const { line, fail } = buildTools(ctx, buildId, runId, state.companyId, again);
    try {
      // A website with key topics has Ask Hakken write it, with the Topical Authority specialist (Anthony, 10 December 2026).
      if ((await ctx.runQuery(internal.topicAdvice.teamTopicsInternal, { buildId, runId })).length) {
        await ctx.scheduler.runAfter(0, internal.topicTeamAdvice.teamStep, { buildId });
        return { ok: true, buildId };
      }
      const run = { companyId: state.companyId, runId };
      const waits = (await ctx.runQuery(internal.topicAdvice.stepInputsInternal, { buildId }))?.waits ?? 0;
      const pass: Pass = {
        ctx, buildId, run, line, begun, state: { companyId: state.companyId, companyWebsiteId: state.companyWebsiteId, month: state.month, runId },
        prepared: await prepareStepJudge(ctx, run), held: await readAnswers(ctx, buildId), giveUp: waits + 1 >= BUSY_WAITS, worked: false,
      };
      const done = await stepsFor(pass);
      if (again && (await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId }))?.advising !== runId) return { ok: false, buildId, why: "The topics were sorted again since." };
      if (done.ended !== "OK") {
        const waitMs = done.ended === "WAIT" ? BUSY_WAIT_MS : 0;
        if (waitMs) {
          await ctx.runMutation(internal.topicAdvice.saveGroupAdviceInternal, { buildId, groupKey: WHOLE_WEBSITE, waits: waits + 1 });
          await line("What to do waits", `It carries on in ${waitMs / 60_000} minutes, where it stopped (wait ${waits + 1} of ${BUSY_WAITS - 1}).`, true);
        }
        await ctx.runMutation(internal.topicMap.stepInternal, { buildId, stage: "ADVISE", ...(waitMs ? { waitMs } : {}) });
        await ctx.scheduler.runAfter(waitMs, internal.topicAdviceRun.adviseStep, { buildId });
        return { ok: true, buildId };
      }
      if (!again) for (const save of done.saves) await ctx.runMutation(internal.topicAdvice.saveGroupAdviceInternal, { buildId, ...save });
      const hard = hardLines(done.saves);
      if (hard.length) await line("Lines that read too hard", hard.slice(0, 10).join(" | "), true);
      const groups = done.saves.filter((save) => save.groupKey !== WHOLE_WEBSITE);
      if (again) {
        const saved = await ctx.runMutation(internal.topicAdvice.finishAdviceInternal, { buildId, runId, status: "SUCCESS", summary: `What to do written again for ${advisedOf(groups)}.`, saves: done.saves });
        return { ok: saved, buildId, ...(saved ? {} : { why: "The topics were sorted again since." }) };
      }
      return await finishBuild(ctx, buildId, pass.state, groups, line);
    } catch (error) {
      return await fail(failureSummary(error));
    }
  },
});

/** A build saved at the brief step before 9 December 2026, or at the plainer-words step before that, and woken by its watch: it finishes, with nothing asked. */
const finishOld = async (ctx: ActionCtx, buildId: Id<"insightTopicBuilds">): Promise<Result> => {
  const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId });
  if (!state || state.status !== "RUNNING" || !state.runId) return { ok: false, buildId, why: "The build isn't running." };
  const { line, fail } = buildTools(ctx, buildId, state.runId, state.companyId);
  try {
    return await finishBuild(ctx, buildId, { companyId: state.companyId, companyWebsiteId: state.companyWebsiteId, month: state.month, runId: state.runId }, [], line);
  } catch (error) {
    return await fail(failureSummary(error));
  }
};
export const briefStep = internalAction({ args: { buildId: v.id("insightTopicBuilds") }, returns: resultValidator, handler: async (ctx, args): Promise<Result> => await finishOld(ctx, args.buildId) });
export const plainStep = internalAction({ args: { buildId: v.id("insightTopicBuilds") }, returns: resultValidator, handler: async (ctx, args): Promise<Result> => await finishOld(ctx, args.buildId) });

const advisedOf = (groups: readonly SavedSteps[]) => `${groups.filter((group) => group.steps.length || group.stepsIn).length} of ${groups.length} groups`;

/** The build's end, once every group's What to do is saved. */
export async function finishBuild(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">, state: BuildState, groups: readonly SavedSteps[], line: Line): Promise<Result> {
  const summary = `Topics sorted and measured, with What to do for ${advisedOf(groups)}.`;
  await line("Saved", summary);
  await ctx.runMutation(internal.topicMap.finishBuildInternal, { buildId, status: "DONE" });
  await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId: state.runId, status: "SUCCESS", summary });
  // On their own, so a fault in clearing up never fails a build that's done.
  await ctx.scheduler.runAfter(0, internal.topicPages.clearOldReads, { month: state.month });
  await ctx.scheduler.runAfter(0, internal.topicMap.clearOldBuilds, { companyWebsiteId: state.companyWebsiteId });
  // The website's topical map is made again beside it, from this month's searches (topical-maps-build-plan-2026-12-10.md).
  await ctx.scheduler.runAfter(0, internal.topicalMaps.startMapInternal, { companyWebsiteId: state.companyWebsiteId });
  return { ok: true, buildId };
}
