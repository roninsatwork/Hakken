/**
 * The kinds of paid work credits are charged for, how each counts its units,
 * and the placeholder prices the Usage plan was drawn with
 * (docs/plans/active/usage-credits-plan.md). Pure: no database.
 */

export type CreditKind = "rankings" | "aiAnswers" | "aiQuestions" | "questionChecks" | "brandRadar" | "keywordResearch" | "siteAudit" | "backlinks" | "assistant" | "taskAlerts" | "taskReports" | "taskResearch" | "sees" | "chatApps" | "autoClassify" | "autoSetup" | "keyTopics";

export type CreditPrice = { credits: number; per: number };

/**
 * Placeholders, as drawn, until the cost audit sets real ones: `credits` for
 * every `per` units. Admin → Settings → Credit prices will hold the real ones.
 */
export const DEFAULT_CREDIT_PRICES: Record<CreditKind, CreditPrice> = {
  rankings: { credits: 4, per: 1_000 },
  aiAnswers: { credits: 1, per: 1 },
  // A question asked of AI assistants from Generative Search's Ask AI assistants, whatever number of them are ticked
  // (generative-search-ask-plan-2026-11-25.md, A7; Anthony, 25 November 2026: "i think 9 or 10 per question posed ... we
  // just charge for the service of asking the question"). Four assistants cost about 7.8 cents together on dev, which
  // the 80% margin puts at 9 credits: 10 is its price.
  aiQuestions: { credits: 10, per: 1 },
  // A tracked question checked at a scheduled check, with every assistant's answer and the first Google check of each
  // search they ran (data-follows-features-2026-11-25.md; Anthony, 26 November 2026, "Yes, build it"). Measured on dev:
  // five answers cost 3.72 cents and the first checks about 1.45 cents more a check, 5.17 cents in all, which the 80%
  // margin puts at 6 credits.
  questionChecks: { credits: 6, per: 1 },
  // A month of Brand radar for one website, yours or a rival's (brand-radar-generative-search-plan-2026-11-26.md; Anthony,
  // 26 November 2026, "yeah do that"). It was charged as one AI answer, 1 credit, while a reading cost 11 to 30 cents
  // on dev: 24 readings, most of them 30. The 80% margin puts 30 cents at 30 credits.
  brandRadar: { credits: 30, per: 1 },
  keywordResearch: { credits: 5, per: 1 },
  siteAudit: { credits: 1, per: 50 },
  backlinks: { credits: 10, per: 1_000 },
  // Ask Hakken, one question: 2 credits since 2026-11-03, up from 1 (page-screen-redo-plan-2026-11-03.md, step 7).
  // Measured on dev, 23 questions cost $0.33 in all, about 1.4 cents each. Kept at an 80% margin with a credit
  // covering 5 cents, that is 2 credits.
  assistant: { credits: 2, per: 1 },
  // Hakken tasks (hakken-tasks-plan.md, across all of it): placeholders until
  // the Watcher's real cost is measured (Anthony, 2026-10-07: "Small
  // placeholder prices") — an alert's daily check, a weekly report, a
  // "find out why".
  taskAlerts: { credits: 1, per: 1 },
  taskReports: { credits: 1, per: 1 },
  taskResearch: { credits: 5, per: 1 },
  // A press of the eye that writes a new bubble (ask-hakken-every-chart-plan-2026-10-31.md, §3; Anthony, 2026-10-30:
  // "each press of the eye needs to consume your credit allowance"): about $0.06 of real cost since code finds the
  // figures, two credits at $0.05 each. A press answered from the words saved that day writes nothing and costs nothing:
  // they're kept until midnight, UK time, while the page's figures stay the same (`seesKeptUntilMidnight`), and on Insights
  // for as long as its figures stay the same (12 December 2026, `seesStillKept`).
  // Priced on 2026-11-03 (page-screen-redo-plan-2026-11-03.md, steps 6 and 7) once a press was made cheaper: four
  // presses on More Handles cost 2.3 to 11.1 cents, 7.8 on average (from 15 earlier in November, some at 50), which at
  // the 80% margin is 39 cents: eight credits at $0.05 each.
  sees: { credits: 8, per: 1 },
  // A question ChatGPT or Claude asked through Hakken's MCP door (ask-hakken-from-ai-chat-apps-plan-2026-11-21.md;
  // Anthony, 2026-11-21: "The mcp needs to use credits per message as well"). The tools read saved figures and ask no
  // model, so the real cost is a few database reads: a placeholder of one credit a question until the cost audit.
  chatApps: { credits: 1, per: 1 },
  // Auto Classify, a page checked for one of a website's Classifications, charged when a company's admin presses it in
  // Settings (clients-mix-build-plan-2026-12-05.md). More Handles' 8,374 pages cost $0.86 in October, about a cent for
  // 100 pages, which the 80% margin puts at about a credit for 100 pages: a placeholder until the cost audit.
  autoClassify: { credits: 1, per: 100 },
  // A website added in Settings and set up by Auto Setup: its names, what the business does, its countries, tracked
  // keywords and tracked AI searches, read from its pages and the web (clients-mix-build-plan-2026-12-05.md; Anthony,
  // 5 December 2026: "adding a website only fills that website"). Twenty credits a website, a placeholder until the
  // cost audit: a run reads up to 25 pages and asks the model a few times, which costs cents.
  autoSetup: { credits: 20, per: 1 },
  // A press of Add topics from your website, or Suggest what it covers, on a website's Key topics in Settings (Anthony, 10
  // December 2026): one answer from a list of its own pages. Two credits, as an Ask Hakken question, a placeholder until
  // the cost audit.
  keyTopics: { credits: 2, per: 1 },
};

/**
 * Credits in a month's plan batch, where neither the company's plan nor
 * Admin → Settings → Credit prices sets a number: 10,000 (Anthony,
 * 2026-10-05: "make the credits default 10,000 credits per month for the
 * moment"), raised the same day from his first placeholder of 1,000.
 */
export const DEFAULT_PLAN_CREDITS = 10_000;
/**
 * The credit packs a company can have each month, or once as an extra (plans-and-credit-packs-plan-2026-12-02.md;
 * Anthony, 2 December 2026: "Yes, those three"): 5p a credit. Written as the first rows of `creditPacks`, which Admin →
 * Settings → Credit packs changes from then on.
 */
export const DEFAULT_CREDIT_PACKS: ReadonlyArray<{ priceGBP: number; credits: number }> = [
  { priceGBP: 25, credits: 500 },
  { priceGBP: 50, credits: 1_000 },
  { priceGBP: 100, credits: 2_000 },
];

/** The first placeholder, which a platform setting saved before the raise may still hold. */
export const FIRST_PLAN_CREDITS = 1_000;
/** What one credit covers in US dollars of real cost, as recommended (outstanding question 1). */
export const DEFAULT_CREDIT_COVERS_USD = 0.05;

/**
 * Which kind a DataForSEO request is, by its registry family. Keyword
 * research's own requests are charged by the lookup instead, never here.
 */
export function creditKindOfFamily(family: string): CreditKind | null {
  switch (family) {
    case "SERP":
    case "DataForSEO Labs":
    case "Keywords Data":
    // Visibility's Local pages: profiles, map checks and local markets are
    // Google results of their own, charged as rankings until the cost audit
    // says otherwise (discovery-local-reputation-ai-plan.md).
    case "Business Data":
      return "rankings";
    case "AI Optimization":
      return "aiAnswers";
    case "On-Page":
      return "siteAudit";
    case "Backlinks":
    // Visibility's Web mentions: pages across the web naming a business, off-site
    // like links, charged as links until the cost audit says otherwise.
    case "Content Analysis":
      return "backlinks";
    default:
      return null;
  }
}

/** The kinds a plan line may carry of its own, in place of its request's (`seoCycleLines.creditKind`). */
export type LineCreditKind = "questionChecks" | "brandRadar";

/**
 * The kind a collection's plan line is charged as: its own when it has one, else its request's. A tracked question's
 * answers, and the first Google check of each search they ran, are charged by the question checked (`questionChecks`):
 * each such line counts nothing and adds only its cost, and the question counts one (`creditQuestionChecked`). A Brand
 * radar reading is its own kind (`brandRadar`), one reading a request, at its own price.
 */
export function creditKindOfLine(line: { creditKind?: LineCreditKind }, family: string): CreditKind | null {
  return line.creditKind ?? creditKindOfFamily(family);
}

function readArgs(taskArgsJson: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(taskArgsJson);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch {
    // An unreadable request still counts as one.
  }
  return {};
}

const countOf = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : null);

/** What a list or batch asks for, in rows: its `limit`, else its keywords or websites; null for a single answer. */
function rowsAskedFor(args: Record<string, unknown>): number | null {
  return countOf(args.limit)
    ?? (Array.isArray(args.keywords) && args.keywords.length > 0 ? args.keywords.length : null)
    ?? (Array.isArray(args.targets) && args.targets.length > 0 ? args.targets.length : null);
}

/**
 * The units one request asks for: an AI answer is one answer whatever it
 * returns; a crawl the pages it may read; a list the rows it asks for, a
 * batch its keywords or websites; anything else one. **Not what is charged
 * since 2026-10-05** (finish-off-plan.md, item 3): a request is counted by
 * what came back (`creditUnitsOfAnswer`). Kept for what a collection line
 * planned before then had counted, and as the most an answer can count.
 */
export function creditUnitsOfRequest(kind: CreditKind, taskArgsJson: string): number {
  if (kind === "questionChecks") return 0;
  // One answer, or one website's month of Brand radar, whatever its request asks for (up to 500 questions).
  if (kind === "aiAnswers" || kind === "brandRadar") return 1;
  const args = readArgs(taskArgsJson);
  if (kind === "siteAudit") return countOf(args.max_crawl_pages) ?? 1;
  return rowsAskedFor(args) ?? 1;
}

/** Whether a request is counted by what comes back — a crawl, a list, a batch — rather than as one answer. */
export function countsWhatCameBack(kind: CreditKind, taskArgsJson: string): boolean {
  if (kind === "aiAnswers" || kind === "brandRadar") return false;
  if (kind === "siteAudit") return true;
  return rowsAskedFor(readArgs(taskArgsJson)) !== null;
}

/**
 * The units a request counts before its answer is in (finish-off-plan.md,
 * item 3): one for a single answer, which is all it can be, and nothing yet
 * for a crawl or a list, which count what comes back when it comes.
 */
export function creditUnitsUpFront(kind: CreditKind, taskArgsJson: string): number {
  if (kind === "questionChecks") return 0;
  return countsWhatCameBack(kind, taskArgsJson) ? 0 : 1;
}

/**
 * The units a request counts once it is answered (finish-off-plan.md, item
 * 3): the pages a crawl crawled, the rows a list or batch brought back —
 * never more than it asked for — one for a single answer, and an AI answer
 * one whatever it says. An answer whose rows were never counted (one
 * recorded before 2026-10-05 with nothing kept to count) counts what was
 * asked for, as it did then.
 */
export function creditUnitsOfAnswer(kind: CreditKind, taskArgsJson: string, rowsReturned: number | undefined): number {
  if (kind === "questionChecks") return 0;
  if (!countsWhatCameBack(kind, taskArgsJson)) return 1;
  const asked = creditUnitsOfRequest(kind, taskArgsJson);
  if (rowsReturned === undefined || !Number.isFinite(rowsReturned)) return asked;
  const came = Math.max(0, Math.floor(rowsReturned));
  // A crawl sent without its page limit has none to hold it to.
  const askedFor = kind === "siteAudit" ? countOf(readArgs(taskArgsJson).max_crawl_pages) : asked;
  return askedFor === null ? came : Math.min(askedFor, came);
}

/** Credits for a run's units: rounded up to a whole credit, and never a charge for nothing. */
export function creditsForUnits(price: CreditPrice, units: number): number {
  if (units <= 0) return 0;
  return Math.max(1, Math.ceil((units * price.credits) / price.per - 1e-9));
}

/**
 * Credits count in UK time (Anthony, 2026-10-05: "UK time"): a month's plan
 * credits start at midnight in the UK on the 1st and end at the next, and a
 * charge's day and month are its UK date's.
 */
const UK = "Europe/London";
const ukDate = new Intl.DateTimeFormat("en-CA", { timeZone: UK, year: "numeric", month: "2-digit", day: "2-digit" });
const ukClock = new Intl.DateTimeFormat("en-GB", { timeZone: UK, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });

/** A moment's date in the UK, `YYYY-MM-DD`. */
export function creditDayOf(at: number): string {
  return ukDate.format(at);
}

/** How far ahead of UTC the UK is at a moment: nothing in winter, an hour in summer. */
function ukOffsetMs(at: number): number {
  const parts = Object.fromEntries(ukClock.formatToParts(at).map((part) => [part.type, part.value]));
  const wall = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
  return wall - Math.floor(at / 1000) * 1000;
}

/**
 * Midnight in the UK at the start of a date, as a moment. The clocks change at
 * 01:00 UTC, so a UK midnight is never skipped or doubled, and the offset an
 * hour before UTC's midnight is the one in force at it.
 */
function ukMidnight(year: number, monthIndex: number, day: number): number {
  const utc = Date.UTC(year, monthIndex, day);
  return utc - ukOffsetMs(utc - 3_600_000);
}

/** The UK month a moment falls in, and when it starts and ends. */
export function creditMonthOf(at: number): { month: string; startsAt: number; endsAt: number } {
  const day = creditDayOf(at);
  const year = Number(day.slice(0, 4));
  const monthIndex = Number(day.slice(5, 7)) - 1;
  return { month: day.slice(0, 7), startsAt: ukMidnight(year, monthIndex, 1), endsAt: ukMidnight(year, monthIndex + 1, 1) };
}

/**
 * When a pack's credits end: midnight in the UK, 12 months on from the day they were added (Anthony, 2026-10-05: "12
 * months"), so credits added on 2 December 2026 end as 2 December 2027 starts. A 29 February rolls on to 1 March.
 */
export function creditsEndAfterYear(at: number): number {
  const day = creditDayOf(at);
  return ukMidnight(Number(day.slice(0, 4)) + 1, Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));
}

/** When the UK day a moment falls in started: its midnight. */
export function ukDayStart(at: number): number {
  const day = creditDayOf(at);
  return ukMidnight(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));
}

/** A month named `YYYY-MM`, and when it starts and ends in the UK. */
export function creditMonthNamed(month: string): { month: string; startsAt: number; endsAt: number } {
  return creditMonthOf(ukMidnight(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 15));
}

/** A collection run's charge: one per collection, website and kind of work. */
export function cycleRunKey(cycleId: string, websiteId: string, kind: CreditKind): string {
  return `cycle:${cycleId}:${websiteId}:${kind}`;
}

/**
 * The part of the app a piece of work was for, as a client knows it from the menu (Anthony, 2026-11-23, on the Usage
 * canvas: "can we use the names like insights - visibility, search console and google analytics", then "lets add all
 * the detail to the capture"). Saved on every charge so Usage can show credits by section.
 */
export const CREDIT_SECTIONS = [
  "visibility", "generativeSearch", "searchConsole", "bingWebmaster", "googleAnalytics", "clarity", "insights", "dashboard",
  "assistant", "mcp", "hakkenTasks", "keywordResearch",
] as const;
export type CreditSection = (typeof CREDIT_SECTIONS)[number];

/** A screen's section, from its key (`searchConsole.performance`, `googleAnalytics.event:purchase`); unknown keys have none. */
export function sectionOfScreen(screen: string | undefined): CreditSection | null {
  const head = screen?.split(".")[0] ?? "";
  if (head === "sites") return "visibility";
  if (head === "bing") return "bingWebmaster";
  return (CREDIT_SECTIONS as readonly string[]).includes(head) ? head as CreditSection : null;
}

/** The section a charge belongs to: its screen's, for work done on one screen; else its kind of work's. */
export function sectionOfWork(kind: CreditKind, screen?: string): CreditSection | null {
  const fromScreen = sectionOfScreen(screen);
  if (kind === "sees") return fromScreen;
  switch (kind) {
    case "rankings":
    case "backlinks":
    case "siteAudit":
      return "visibility";
    // The AI answers are Generative Search's: the assistants' apps, Google's AI Mode, the fan-out queries and, since
    // 26 November 2026, Brand radar (brand-radar-generative-search-plan-2026-11-26.md, step 2).
    case "aiAnswers":
    case "aiQuestions":
    case "questionChecks":
    case "brandRadar":
      return "generativeSearch";
    case "keywordResearch":
      return "keywordResearch";
    case "assistant":
      return "assistant";
    case "chatApps":
      return "mcp";
    case "taskAlerts":
    case "taskReports":
    case "taskResearch":
      return "hakkenTasks";
    // A website's Classifications are set in Settings, which is no section of the menu.
    case "autoClassify":
    case "autoSetup":
    case "keyTopics":
      return null;
  }
}
