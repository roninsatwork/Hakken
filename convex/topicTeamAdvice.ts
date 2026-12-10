"use node";

import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, type ActionCtx } from "./_generated/server";
import { ask, modelFor } from "./insightsAsk";
import type { TeamMember } from "./insightsTeam";
import { failureSummary } from "./roleRuns";
import { buildTools, finishBuild } from "./topicAdviceRun";
import { readOwnPages } from "./topicBuildReads";
import { writtenStepValidator } from "./topicMapSchema";
import { askTexts, prepareStepJudge, stepJudgeOn } from "./topicStepJudge";
import { systemFor, writerOf, type Line } from "./topicalAuthorityRun";
import { appError } from "./utils/appError";
import { BUSY_WAIT_MS, BUSY_WAITS } from "./utils/topicalAuthority";
import { briefItems, CHOOSE_FORMAT, choosePrompt, LIKELY_YES, questionCheck, questionText, readChoices, toWrite, websiteItems, type BriefItem } from "./utils/topicBrief";
import { WHOLE_WEBSITE } from "./utils/topicCounts";
import { candidatesFrom, findingsFrom, type Findings, type Question } from "./utils/topicFindings";
import { bareHost, inReadBatches } from "./utils/topicMapBatches";
import { ownPageIndex } from "./utils/topicOwnPages";
import { kindOfPage, mainHeading, STAND, TEAM_FIXED, TEAM_TASK, checkStand, checkTeamSteps, teamAgainPrompt, teamPrompt, type PlacedKeyword, type ToWrite } from "./utils/topicTeamAdvice";

/**
 * One key topic's What to do, written by Ask Hakken with the Topical Authority specialist (stage 3 of
 * `docs/plans/active/what-to-do-plan-2026-12-10.md`). Code finds the short list from saved figures (`utils/topicFindings.ts`) and
 * Jev answers what can't be counted, each answer kept for the build. The specialist chooses up to three steps from that list with
 * the wiki, and the Head of Strategy writes them up. No page is read and no home page is compared. `teamStep` writes a build's
 * topics one at a time, and they're shown together once all are done. `writeTopic` writes one by hand and saves nothing the app shows.
 */

const THINKING = "LOW";
const CHOOSE_TOKENS = 3_000;
const WRITE_TOKENS = 5_000;
const ASK_MS = 2 * 60 * 1000;
/** Kept back for the words while the steps are chosen, so a run never pays to choose them and then can't write. */
const WORDS_CHARS = 12_000;

type Inputs = { does: string; gone: string[]; sites: { websiteId: Id<"websites">; host: string; name: string; origin: string }[] };
type Run = { runId: Id<"agentRuns">; companyId: Id<"companies">; host: string };
type ShortList = { findings: Findings; yourPages: string[] };

async function keywordsOf(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">, topicKeys: readonly string[]): Promise<PlacedKeyword[]> {
  const wanted = new Set(topicKeys);
  const rows: PlacedKeyword[] = [];
  for (let cursor: string | null = null, done = false; !done;) {
    const part: { rows: PlacedKeyword[]; cursor: string; done: boolean } = await ctx.runQuery(internal.topicKeyStore.placedKeywords, { buildId, cursor });
    rows.push(...part.rows.filter((row) => wanted.has(row.topicKey)));
    cursor = part.cursor;
    done = part.done;
  }
  return rows;
}

/** The most crawled addresses read for forwards: more than a website of thousands of pages holds over a few crawls. */
const MOST_CRAWL_ROWS = 10_000;

/** The website's old addresses with the page each forwards to, from its newest crawl of each. */
async function forwardsOf(ctx: ActionCtx, websiteId: Id<"websites">, host: string): Promise<Map<string, string>> {
  const seen = new Set<string>();
  const forwards = new Map<string, string>();
  for (let cursor: string | null = null, done = false; !done && seen.size < MOST_CRAWL_ROWS;) {
    const part: { rows: { page: string; to: string | null }[]; cursor: string; done: boolean } = await ctx.runQuery(internal.topicAdvice.forwardsPageInternal, { websiteId, cursor });
    for (const row of part.rows) {
      if (seen.has(row.page)) continue;
      seen.add(row.page);
      if (!row.to) continue;
      try {
        const to = new URL(row.to, `https://${host}`);
        if (bareHost(to.hostname) === host && to.pathname.replace(/\/+$/, "") !== row.page.replace(/\/+$/, "")) forwards.set(row.page, to.pathname);
      } catch {
        // An address that isn't one forwards nowhere we can follow.
      }
    }
    cursor = part.cursor;
    done = part.done;
  }
  return forwards;
}

/**
 * The short list for every key topic, from saved figures. Jev answers only the questions about `groupKey` it hasn't answered for
 * this build, or all of them where it's null, and the answers are kept. Nothing is read from the web.
 */
async function shortList(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">, args: { holdId: Id<"companyWebsites">; month: string; inputs: Inputs; run: Run; line: Line; groupKey: string | null }): Promise<ShortList> {
  const { inputs, run, line } = args;
  const found = await ctx.runQuery(internal.topicAdvice.findingInputsInternal, { buildId });
  if (!found?.keyTopics.length) throw appError("NOT_FOUND", "The website has no key topics.");
  const forwards = await forwardsOf(ctx, found.websiteId, found.host);
  const groupOf = new Map(found.keyTopics.flatMap((topic) => topic.topicKeys.map((key) => [key, topic.groupKey] as const)));
  const keywords = await keywordsOf(ctx, buildId, [...groupOf.keys()]);
  const gone = new Set(inputs.gone);
  const own = (await readOwnPages(ctx, args.holdId)).filter((page) => !gone.has(page.page));
  const index = ownPageIndex(own);
  const selling = index.pages.filter((each) => each.range && kindOfPage(each.page.page) === "SERVICE").map((each) => each.page);
  const yourPages = selling.map((page) => (page.title ? `${page.page} | ${page.title}` : page.page));
  // Main headings from the pages read this month already, for nothing: a page not read has none.
  const origin = inputs.sites[0]?.origin ?? `https://${run.host}`;
  const urls = ["/", ...selling.map((page) => page.page)].map((page) => `${origin}${page}`);
  const read = await inReadBatches(urls, async (batch) => await ctx.runQuery(internal.topicPages.pageReadsInternal, { urls: batch, month: args.month }));
  const headings = new Map(read.flatMap((row) => { const heading = row.read ? mainHeading(row.text) : null; return heading ? [[row.url.slice(origin.length) || "/", heading] as const] : []; }));
  const candidates = candidatesFrom({
    hosts: inputs.sites.map((site) => site.host), own, headings, forwards: forwards,
    topics: found.keyTopics.map((topic) => ({ key: topic.groupKey, name: topic.name, covers: topic.covers, keywords: keywords.filter((row) => groupOf.get(row.topicKey) === topic.groupKey) })),
  });
  const kept = new Map((await ctx.runQuery(internal.topicAdvice.findingAnswersInternal, { buildId })).map((each) => [each.key, each.value]));
  const open = candidates.questions.filter((question) => !kept.has(question.key) && (args.groupKey === null || question.topicKey === args.groupKey));
  if (open.length) {
    const prepared = await prepareStepJudge(ctx, run);
    if (!stepJudgeOn(prepared).checks) throw appError("CONFLICT", "Jev's page check is off, so the short list can't be checked.");
    const sells = [inputs.does, ...found.keyTopics.map((topic) => `${topic.name}: ${topic.covers}`)].filter(Boolean).join("\n");
    const got: { key: string; value: number }[] = [];
    for (const asks of ["SAME_THING", "COULD_BUY", "SOLD"] as const) {
      const these = open.filter((question) => question.asks === asks);
      if (!these.length) continue;
      const said = await askTexts(ctx, run, prepared, [questionCheck(asks)], these.map((question) => ({ key: question.key, business: inputs.sites[0]?.name ?? run.host, text: questionText(candidates, question, sells, yourPages) })));
      for (const { key, yes } of said) { const value = yes?.[asks]; if (typeof value === "number") got.push({ key, value }); }
    }
    if (got.length) await ctx.runMutation(internal.topicAdvice.saveFindingAnswersInternal, { buildId, answers: got });
    for (const { key, value } of got) kept.set(key, value);
    const word = (question: Question) => `${(kept.get(question.key) ?? -1).toFixed(2)} ${question.asks} ${question.ours ? `${question.ours} with ` : ""}${question.theirs}`;
    await line("Jev's answers", `${got.length} of ${open.length} answered.\n${open.map(word).join("\n")}`, got.length < open.length);
  }
  return { findings: findingsFrom(candidates, new Map([...kept].map(([key, value]) => [key, value >= LIKELY_YES]))), yourPages };
}

/** The most one key topic's What to do may cost. Choosing from a short list is far less than reading pages was (15 to 36 cents a topic). */
const TOPIC_MOST_USD = 0.45;

type Written = { ok: boolean; why?: string; runId?: Id<"agentRuns">; stand: string[]; steps: { title: string; paragraphs: string[] }[]; left: string[] };

/** The Head of Strategy writes the steps and where the business stands, held to the facts, sent back once where a rule is broken. */
async function writeUp(ask: (what: string, job: string, prompt: string) => Promise<unknown>, business: string, name: string, things: readonly ToWrite[], standing: readonly string[], line: Line, left: string[]): Promise<{ stand: string[]; steps: { title: string; paragraphs: string[] }[] }> {
  // Nothing found and nothing to say: no words are paid for.
  if (!things.length && !standing.length) return { stand: [], steps: [] };
  const job = [TEAM_TASK, TEAM_FIXED].join("\n\n");
  const facts = [...standing, ...things.flatMap((thing) => thing.facts)];
  const answer = await ask(`What to do for ${name}`, job, teamPrompt(business, name, things, standing));
  let checked = [checkStand(answer, name, facts), ...checkTeamSteps(answer, things)];
  if (checked.some((each) => each.faults.length)) {
    await line("Sent back", checked.flatMap((each) => each.faults.map((fault) => `${each.id}: ${fault}`)).join("\n"), true);
    const bad = things.filter((thing) => checked.some((each) => each.id === thing.id && each.faults.length));
    const again = await ask(`What to do for ${name}, mended`, job, teamAgainPrompt(business, name, things, checked, standing));
    const mended = [...(checked[0]?.faults.length ? [checkStand(again, name, facts)] : []), ...checkTeamSteps(again, bad)];
    checked = checked.map((each) => mended.find((one) => one.id === each.id) ?? each);
  }
  for (const each of checked) if (each.faults.length) left.push(`${each.id === STAND ? "Where you stand" : things.find((thing) => thing.id === each.id)?.thing}: its words broke a rule. ${each.faults.join(" ")}`);
  const ok = checked.filter((each) => each.step && !each.faults.length);
  return { stand: ok.find((each) => each.id === STAND)?.step?.paragraphs ?? [], steps: ok.filter((each) => each.id !== STAND).flatMap((each) => (each.step ? [each.step] : [])) };
}

/** One key topic's What to do. `runId` carries on a run that stopped, whose answers are kept; `last` is whether a fault now ends it. */
async function writeKeyTopic(ctx: ActionCtx, args: { buildId: Id<"insightTopicBuilds">; groupKey: string; mostUsd: number; runId?: Id<"agentRuns">; last: boolean }): Promise<Written> {
    const { buildId } = args;
    const specialist: TeamMember | null = await ctx.runQuery(internal.topicalAuthority.specialistInternal, {});
    const lead: TeamMember | null = await ctx.runQuery(internal.seoReports.summaryWriter, {});
    if (!specialist?.isActive || !lead?.isActive) return { ok: false, why: "The Topical Authority specialist or the Head of Strategy is off.", stand: [], steps: [], left: [] };
    const begun = await ctx.runMutation(internal.topicAdvice.beginTeamInternal, { buildId, groupKey: args.groupKey, ...(args.runId ? { runId: args.runId } : {}) });
    if (!begun) return { ok: false, why: "It isn't a key topic of a finished build.", stand: [], steps: [], left: [] };
    const { runId, companyId, companyWebsiteId, month, name, covers } = begun;
    const line: Line = async (heading, detail, failed = false) => { await ctx.runMutation(internal.roleRuns.logRunLine, { runId, companyId, heading, detail, failed }); };
    const left: string[] = [];
    try {
      const inputs = await ctx.runQuery(internal.topicAdvice.stepInputsInternal, { buildId });
      const own = inputs?.sites[0];
      if (!inputs || !own) throw appError("NOT_FOUND", "The build's websites are gone.");
      const run = { runId, companyId, host: own.host };
      const business = `${own.name} (${own.host}). ${inputs.does}`;
      /** The most an ask can cost, by its length and the model's saved price. One that could pass the limit is never sent. */
      const mostOf = async (member: TeamMember, chars: number, outputTokens: number): Promise<number> =>
        await ctx.runQuery(internal.topicAdvice.mostAskUsdInternal, { modelId: (await modelFor(ctx, run, member)).modelId, chars, outputTokens });
      const askWithin = async (member: TeamMember, what: string, told: string, prompt: string, tokens: number, keepBack = 0): Promise<unknown> => {
        const most = await mostOf(member, told.length + prompt.length, tokens);
        const { beforeUsd, spentUsd } = await ctx.runQuery(internal.topicAdvice.spentBeforeInternal, { runId, what });
        if (beforeUsd + most + keepBack > args.mostUsd || spentUsd > args.mostUsd) throw appError("CONFLICT", `It has spent $${spentUsd.toFixed(3)} of the $${args.mostUsd} it may, and ${what} could cost $${most.toFixed(3)}, so it wasn't asked.`);
        return await ask(ctx, run, member, what, told, prompt, ASK_MS, undefined, false, THINKING, tokens);
      };

      // 1. The short list, from saved figures, with Jev's answers.
      const { findings, yourPages } = await shortList(ctx, buildId, { holdId: companyWebsiteId, month, inputs, run, line, groupKey: args.groupKey });
      const topic = findings.topics.find((each) => each.key === args.groupKey);
      if (!topic) throw appError("NOT_FOUND", `${name} has no keywords in this build.`);
      const items = briefItems(topic);
      await line("The short list", items.map((item) => `${item.id} (${item.kind}): ${item.facts.join(" ")}`).join("\n\n") || "Nothing.");

      // 2. The specialist chooses the steps from it, with the wiki.
      const keepBack = await mostOf(lead, WORDS_CHARS, WRITE_TOKENS);
      let chosen: ReturnType<typeof readChoices>["chosen"] = [];
      let none: string | null = null;
      if (items.some((item) => item.kind !== "LEAVE" && item.kind !== "STRONG")) {
        const system = await systemFor(ctx, specialist, line);
        const read = readChoices(await askWithin(specialist, `the steps for ${name}`, system(CHOOSE_FORMAT), choosePrompt(business, name, covers, items, yourPages), CHOOSE_TOKENS, keepBack), items, yourPages);
        ({ chosen, none } = read);
        left.push(...read.left);
      }
      await line("The steps chosen", [...chosen.map((each) => `${each.id}: ${each.todo}${each.link ? ` Link: ${each.link}` : ""}`), ...(none ? [`Nothing more: ${none}`] : [])].join("\n") || "None.");

      // 3. Ask Hakken's Head of Strategy writes it up, on the model set for the eye's words.
      const head = await writerOf(ctx, lead, companyId, line);
      const standing = [...items.filter((item: BriefItem) => item.kind !== "MISSING" && !chosen.some((each) => each.id === item.id)).flatMap((item) => item.facts), ...(none ? [none] : [])];
      const { stand, steps } = await writeUp(async (what, job, prompt) => await askWithin(head, what, job, prompt, WRITE_TOKENS), business, name, toWrite(chosen, items), standing, line, left);
      await line("What to do", [...stand, ...steps.map((step) => [step.title, ...step.paragraphs].join("\n"))].join("\n\n") || "No step.");
      if (left.length) await line("No step for", left.join("\n"));
      await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId, status: "SUCCESS", summary: `${steps.length} steps written for ${name}.` });
      return { ok: true, runId, stand, steps, left };
    } catch (error) {
      const why = failureSummary(error);
      await line("Stopped", why, true);
      if (args.last) await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId, status: "FAILED", summary: why });
      return { ok: false, why, runId, stand: [], steps: [], left };
    }
}

/**
 * The main Topics page's What to do, once every key topic has its own: the three weakest things sold, each with its topic's first
 * step, and what's strong. Its facts are code's. Jev has answered every topic's questions by now, so nothing is asked again.
 */
async function writeWebsite(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">, runId: Id<"agentRuns">, companyId: Id<"companies">, firstSteps: ReadonlyMap<string, string>, line: Line): Promise<{ title: string; paragraphs: string[] }[]> {
  const lead: TeamMember | null = await ctx.runQuery(internal.seoReports.summaryWriter, {});
  const inputs = await ctx.runQuery(internal.topicAdvice.stepInputsInternal, { buildId });
  const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId });
  const own = inputs?.sites[0];
  if (!lead?.isActive || !inputs || !own || !state) return [];
  const run = { runId, companyId, host: own.host };
  const { findings } = await shortList(ctx, buildId, { holdId: state.companyWebsiteId, month: state.month, inputs, run, line, groupKey: null });
  const items = websiteItems(findings);
  const things: ToWrite[] = findings.weakest.flatMap((subject, at) => {
    const item = items[at];
    const first = firstSteps.get(subject.topicKey);
    return item ? [{ id: item.id, thing: findings.topics.find((topic) => topic.key === subject.topicKey)?.name ?? item.name, ours: subject.ours, theirs: subject.theirs, isNew: false, facts: item.facts, points: [{ lacks: "", todo: first ? `The first step in its key topic: ${first}` : "See its key topic for what to do.", terms: [] }] }] : [];
  });
  if (!things.length) return [];
  const head = await writerOf(ctx, lead, companyId, line);
  const business = `${own.name} (${own.host}). ${inputs.does}`;
  const left: string[] = [];
  const { stand, steps } = await writeUp(async (what, job, prompt) => await ask(ctx, run, head, what, job, prompt, ASK_MS, undefined, false, THINKING, WRITE_TOKENS), business, "the whole website", things, items.filter((item) => item.kind === "STRONG").flatMap((item) => item.facts), line, left);
  if (left.length) await line("Main page: no step for", left.join("\n"), true);
  return [...steps, ...(stand.length ? [{ title: "Where you're strong", paragraphs: stand }] : [])];
}

export const writeTopic = internalAction({
  args: { buildId: v.id("insightTopicBuilds"), groupKey: v.string(), mostUsd: v.number() },
  returns: v.object({ ok: v.boolean(), why: v.optional(v.string()), runId: v.optional(v.id("agentRuns")), stand: v.array(v.string()), steps: v.array(writtenStepValidator), left: v.array(v.string()) }),
  handler: async (ctx, args): Promise<Written> => await writeKeyTopic(ctx, { ...args, last: true }),
});

/**
 * A build's next key topic written, handing on to itself until each has its steps, then all of them shown at once: at the end of
 * the monthly build, or when its key topics have changed (`topicAdvice.adviseAgain`), where only those changed are written. One
 * that fails is tried again after a wait, from the answers it already has. Failed three times, its page says so and the rest go on:
 * one topic never costs a month's report.
 */
export const teamStep = internalAction({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: v.object({ ok: v.boolean(), why: v.optional(v.string()) }),
  handler: async (ctx, { buildId }): Promise<{ ok: boolean; why?: string }> => {
    const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId });
    const again = state?.status === "DONE";
    const runId = again ? state.advising : state?.status === "RUNNING" ? state.runId : null;
    if (!state || !runId) return { ok: false, why: "The build isn't running." };
    const { line, fail } = buildTools(ctx, buildId, runId, state.companyId, again);
    const stopped = async (why: string) => { await fail(why); return { ok: false, why }; };
    try {
      const topics = await ctx.runQuery(internal.topicAdvice.teamTopicsInternal, { buildId, runId });
      const next = topics.find((topic) => !topic.steps && !topic.failed);
      if (!next) {
        const failed = topics.filter((topic) => !topic.steps);
        // None could be written: what's shown now stays.
        if (again && failed.length === topics.length) return await stopped(failed[0]?.failed ?? "The website has no key topics.");
        const firstSteps = new Map(topics.flatMap((topic) => (topic.steps?.[0] ? [[topic.groupKey, topic.steps[0].title] as const] : [])));
        const website = await writeWebsite(ctx, buildId, runId, state.companyId, firstSteps, line).catch(async (error: unknown) => { await line("Main page", failureSummary(error), true); return []; });
        const saves = [{ groupKey: WHOLE_WEBSITE, steps: website }, ...topics.map(({ groupKey, steps, stand, standing, failed: why }) => (steps ? { groupKey, steps, stand, standing } : { groupKey, failed: why ?? "It wasn't written." }))];
        if (again) return { ok: await ctx.runMutation(internal.topicAdvice.finishAdviceInternal, { buildId, runId, status: "SUCCESS", summary: `What to do written for ${topics.length - failed.length} of ${topics.length} key topics.`, saves }) };
        for (const save of saves) await ctx.runMutation(internal.topicAdvice.saveGroupAdviceInternal, { buildId, ...save });
        await finishBuild(ctx, buildId, { companyId: state.companyId, companyWebsiteId: state.companyWebsiteId, month: state.month, runId }, topics.map(({ groupKey, steps }) => ({ groupKey, steps: steps ?? [] })), line);
        return { ok: true };
      }
      // The watch was set by the step before, so one cut off again and again is stopped (`topicMap.watchBuild`), never begun for ever.
      const tries = next.tries + 1;
      const last = tries >= BUSY_WAITS;
      const written = await writeKeyTopic(ctx, { buildId, groupKey: next.groupKey, mostUsd: TOPIC_MOST_USD, last, ...(next.topicRunId ? { runId: next.topicRunId } : {}) });
      // No run was begun where an agent is off, which trying again doesn't mend.
      const over = !written.ok && (last || !written.runId);
      await ctx.runMutation(internal.topicAdvice.saveDraftInternal, { buildId, groupKey: next.groupKey, forRun: runId, runId: written.runId ?? runId, tries, ...(written.ok ? { steps: written.steps, stand: written.stand } : over ? { failed: written.why ?? "It wasn't written." } : {}) });
      await line(next.name, written.ok ? `${written.steps.length} steps written.` : `Try ${tries} of ${BUSY_WAITS} stopped. ${written.why}`, !written.ok);
      const waitMs = written.ok || over ? 0 : BUSY_WAIT_MS;
      await ctx.runMutation(internal.topicMap.stepInternal, { buildId, stage: "ADVISE", ...(waitMs ? { waitMs } : {}) });
      await ctx.scheduler.runAfter(waitMs, internal.topicTeamAdvice.teamStep, { buildId });
      return { ok: true };
    } catch (error) {
      return await stopped(failureSummary(error));
    }
  },
});
