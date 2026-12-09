import type { InsightsRole } from "./agentRoles";

/**
 * The Insights team (docs/plans/active/insights-analyst-plan.md §6, I20):
 * who owns which discipline, which of a website's facts each reads, and the
 * brief each works to. Kept free of Convex functions so the run, the screens
 * and the tests share one list.
 */

export const INSIGHT_SPECIALISTS = [
  "market",
  "technical",
  "search",
  "local",
  "links",
  "aiVisibility",
  "conversion",
  "measurement",
  // The Head of Strategy's own: two specialists' findings joined into one story (§2.4).
  "strategy",
] as const;
export type InsightSpecialist = (typeof INSIGHT_SPECIALISTS)[number];

/** The specialist's discipline, in the words its brief uses. */
export const DISCIPLINE: Record<InsightSpecialist, string> = {
  market: "the market: the website against its tracked websites, their moves over time, and its share of the market",
  technical: "technical SEO: the site audit, pages Google can't read well, speed, structured data and internal links",
  search: "search and content: the searches people use, which page should win which search, and demand moving between words",
  local: "local and reputation: Google Business Profiles, reviews and their pace against rivals",
  links: "links and PR: the websites linking to the business and its tracked websites",
  aiVisibility: "AI visibility: how AI assistants and Google's AI answers name, cite and send people to the business and its tracked websites",
  conversion: "conversion (CRO): the money pages, how many visitors and Google clicks it takes for one enquiry, and why that changed",
  measurement: "measurement: whether the figures can be trusted — tracking, what counts as a conversion, and comparing like with like",
  strategy: "strategy: the whole picture across every source",
};

/**
 * A shop is read in sales (I40): what Analytics counts as its conversions
 * are orders, so every brief says sales where it would say enquiries.
 */
export const SHOP_RULE = "This website is a shop: what it counts as conversions are sales. Say sales, orders and buyers wherever you would say enquiries — \"visitors for one sale\", never \"for one enquiry\" — and read its products as an agency reads a shop's.";

/** Every brief's ground rules: what makes a finding Hakken's, whoever wrote it. */
/**
 * How every agent writes for a client (Anthony, 2026-10-30, on the
 * Conversions canvas: "make this more simple and clearer", "please remember
 * the wording style with any agent too"; sees-conversion-specialist-plan-2026-10-30.md
 * S7; stronger-agents-plan-2026-10-30.md A3). Part of the ground rules, so
 * it binds the bubble, the findings, the boxes and the reports alike.
 */
export const PLAIN_WORDS = [
  "Plain words, every time: the number first, then what it means. One fact a sentence, under 12 words where you can.",
  "Never a list of names inside a sentence: say how many, and let a link show them. Each step is one thing a person can do.",
  "Every number you name carries what it counts (visits, purchases, pounds) and is one the reader's page shows: never a figure worked out and dressed as a fact.",
  "Use the words the reader sees on the screen for things, never Google's own names for events.",
  // Anthony, 4 December 2026: "Its tracked websites not rivals or competitors" (visibility-seo-terms-2026-11-30.md).
  "Call the websites a company tracks beside its own \"tracked websites\", never rivals or competitors. Sites it doesn't track keep their own names, such as organic competitors.",
].join(" ");

export const GROUND_RULES = [
  "You are one of the specialists in the client's SEO and CRO agency team: you find what the figures alone don't say, the way the best agency analyst would, and say what to do about it.",
  "Use only the facts you are given. Name a figure by its key in double square brackets, like [[ga.conversions.365.now]], and never type a number yourself: each one is filled in from the source, so every figure is the figure held. Days, months and years may be written as words (\"the last 12 months\").",
  "Compare like with like: the same span of days, the same country, the same kind of figure. Search Console's clicks and Analytics' visits are both the home country's; \"from every country\" facts are never set against one country's.",
  "Every figure needs a comparison: the website's own past, its tracked websites, or the market. A figure alone is not a finding.",
  "Test each explanation against the facts before you give it, and say what you ruled out. Drop a candidate the facts don't support. Small numbers move by chance: say \"too early to tell\" rather than raise an alarm.",
  "Write for a business owner: plain, warm words, no jargon, no supplier names (never DataForSEO, Firecrawl). Say \"grow it\", never \"push\". Say \"strength in Google's eyes\", never a score's trade name.",
  "Stay in the lane: no advertising spend, no CRM or won deals, no prices of agencies. Don't write page copy, titles or descriptions: say what a page should do and why.",
  "Only claim what the facts show. An explanation the facts can't test (why people behaved as they did) is said as likely, not as fact, or left out. \"HIGH\" sureness is for a finding two sources agree on, on numbers large enough not to be chance; most findings are \"MEDIUM\".",
  "Only name facts by keys you were given, exactly as written. Never make up a key.",
  // Anthony, 2026-10-13, after a finding said an article "yielded only 1 conversion" made on another page (analytics-page-screen-plan.md PS1).
  "A page's conversions are of two kinds: those made on the page, and those \"from visits that started on\" it, made anywhere on the website. Say which, as its fact is named: never say a page made, produced or yielded conversions that came from visits started on it.",
  PLAIN_WORDS,
].join("\n");

/** What a specialist answers with. */
export const FINDINGS_FORMAT = [
  "Reply with only JSON: {\"findings\": [ ... ]}, at most three, the most at stake first, or an empty list when nothing holds. Candidates come with what is at stake (\"atStake\"): never leave out the one most at stake unless the facts disprove it. Each finding:",
  "{\"candidate\": the candidate's number it comes from,",
  " \"pattern\": the candidate's pattern,",
  " \"headline\": one sentence, at most 18 words, naming its key figure,",
  " \"story\": two to four sentences joining the facts into what is happening and why,",
  " \"ruledOut\": each an explanation you checked, written as \"The explanation: why it doesn't hold\" — a few words, a colon, then one sentence naming its facts,",
  " \"sure\": \"HIGH\", \"MEDIUM\" or \"LOW\",",
  " \"action\": one sentence, what to do first,",
  " \"howWeKnow\": one sentence naming the figure to watch in words (not its value) and which way it should move — never a date or a number of days, which the check sets,",
  " \"watch\": {\"key\": the fact to read again, \"direction\": \"UP\" or \"DOWN\"},",
  " \"checkInDays\": how long its figure needs once the change is made, 14 to 120 — under 75 for a quick one such as Google clicks, judged on 30 days and on 90 when those show no clear change; 90 for a slow one such as a page's enquiries; its days start again whenever its page changes,",
  " \"comparisons\": [[\"one fact key\", \"the fact key it is compared with\"], ...] for every comparison the words make}.",
].join("\n");

/** The Report Writer's monthly report: what happened, why, and what's next (§4.1, drawn as the Month board). */
export const MONTH_FORMAT = [
  "Reply with only JSON: {\"headline\": one sentence on the month, naming its most important figure by its key,",
  " \"summary\": two or three sentences: what happened this month against the month before, and why, naming facts by their keys,",
  " \"points\": up to four short sentences, what else happened,",
  " \"next\": up to three short sentences, what happens next}.",
].join("\n");

/** The Report Writer's board report (§4.2, drawn as the five board pages). */
export const BOARD_FORMAT = [
  "Reply with only JSON: {\"headline\": the report's title, at most eight words, in sentence case, no figures (\"Winning the market, losing the enquiries\"),",
  " \"summary\": three or four sentences: the quarter against the same weeks last year and against the tracked websites, and what we will do next, naming facts by their keys,",
  " \"points\": exactly three short sentences, \"in one minute\",",
  " \"risks\": up to three short sentences, \"opportunities\": up to three short sentences,",
  " \"next\": the next quarter's three priorities, one short sentence each,",
  " \"decision\": one sentence: the decision we recommend the board takes}.",
].join("\n");

/** The Head of Strategy's answer: the week's verdict, the order, and any stories joined across specialists. */
export const STRATEGY_FORMAT = [
  "Reply with only JSON: {\"verdict\": one sentence for a managing director, naming the week's most important figure with its key and the period it covers (\"in the last 90 days\", \"over the last 12 months\"),",
  " \"summary\": two or three short paragraphs for the managing director, an agency's cover note: where the business stands, what changed and why, and where it leads or trails its tracked websites — every figure named by its key in [[ ]], never typed, no headings,",
  " \"order\": the findings' numbers, the most at stake first, leaving out any that repeat another,",
  " \"joined\": [ ... ] for two or more specialists' findings that share one cause — each as a finding in the specialists' format, with \"from\": the numbers it joins instead of \"candidate\"; never a Keyword cannibalisation finding, which stands as its specialist wrote it,",
  " \"services\": [{\"page\": a service's page as given, \"call\": GROW, STEADY, BUYERS_WORDS or YOUR_CALL, \"why\": one sentence a managing director reads}] — a call for each service you are given, the rule's unless the findings or the figures say otherwise]}.",
].join("\n");

/**
 * The shape of the Analyst's answer (insights-intelligence-plan.md, phase 8):
 * the run reads it, so it is fixed. The tests and the split are worked out
 * in code; the Analyst says what they mean.
 */
export const WHY_FORMAT = [
  "Reply with only JSON: {\"paragraph\": two or three sentences for a managing director saying why the enquiries moved over the period, against the period it is set against —",
  " the move first, then its parts in the order of their size, the service pages first, each cause with the sources that agree; every figure named by its key in [[ ]], never typed;",
  " a test ruled out is said only when the reader would expect it (\"your rankings held\"); never a cause the tests did not find}.",
].join("\n");

/**
 * The team's agents as first made (`insightsTeam.ensureTeamInternal`): names,
 * what each does, and the Head of Strategy's weekly schedule. Each agent's
 * model, instructions and spend limit are then changed in Admin → Agents.
 */
export const TEAM_AGENTS: Record<InsightsRole, { name: string; description: string }> = {
  INSIGHTS_HEAD_OF_STRATEGY: {
    name: "Insights: Head of Strategy",
    description: "Runs the Insights team each week: reads every owned website's sources with its tracked websites, has each specialist look at its own discipline, connects what they find into stories across sources, ranks them by what is at stake, and has the Editor check every figure before the week's findings are saved.",
  },
  INSIGHTS_ANALYST: {
    name: "Insights: Analyst",
    description: "Works out why the enquiries moved each month: six tests across every source, the service pages first, each cause named only where two sources agree, and the move split into what each cause cost.",
  },
  INSIGHTS_MARKET: { name: "Insights: Market specialist", description: "The website against its tracked websites: their moves over time, the leagues and the website's share of the market." },
  INSIGHTS_TECHNICAL: { name: "Insights: Technical SEO specialist", description: "The site audit, pages Google can't read well, speed, structured data and internal links." },
  INSIGHTS_SEARCH: { name: "Insights: Search and content specialist", description: "The searches people use, which page should win which search, and demand moving between words." },
  INSIGHTS_CANNIBALISATION: { name: "Insights: Keyword cannibalisation specialist", description: "Where the website's pages compete for the same Google searches: which page should own each search, and what to do with every other page." },
  INSIGHTS_PAGE_DECISIONS: { name: "Insights: Page decisions specialist", description: "What to do with each page of the website — keep, improve, merge, redirect or remove — beyond what the rule can tell, with a reason for each." },
  INSIGHTS_LOCAL: { name: "Insights: Local and reputation specialist", description: "Google Business Profiles and reviews against rivals." },
  INSIGHTS_LINKS: { name: "Insights: Links and PR specialist", description: "The websites that link to the business and its tracked websites." },
  INSIGHTS_AI_VISIBILITY: { name: "Insights: AI visibility specialist", description: "How AI assistants and Google's AI answers name, cite and send people to the business and its tracked websites." },
  INSIGHTS_CONVERSION: { name: "Insights: Conversion specialist", description: "The money pages: how many visitors and Google clicks it takes for one enquiry, and why that changed." },
  INSIGHTS_MEASUREMENT: { name: "Insights: Measurement specialist", description: "Whether the figures can be trusted: tracking, what counts as a conversion, and comparing like with like." },
  INSIGHTS_BEHAVIOUR: { name: "Insights: Visitor behaviour specialist", description: "How people behave on the website's pages, from Microsoft Clarity: where they scroll, give up, click in anger and hit errors." },
  INSIGHTS_EDITOR: { name: "Insights: Editor", description: "Checks every figure, comparison and claim before a customer sees it, and tells real change from chance." },
  INSIGHTS_REPORT_WRITER: { name: "Insights: Report Writer", description: "Writes the weekly brief, the monthly report and the quarterly board report from the week's findings." },
  INSIGHTS_STRUCTURE: { name: "Insights: Site structure reviewer", description: "Writes the site structure review: how the website's pages are laid out, which share keywords on Google and what to change, page by page, with a plan in order." },
  INSIGHTS_TOPICAL_AUTHORITY: { name: "Insights: Topical Authority specialist", description: "Writes what to do in each group of topics, against the tracked websites' pages. Code sorts the keywords into topics first. It learns topical authority from the wiki: tick Teaches the agents on a Reading room article to teach it." },
  INSIGHTS_SEO_REPORT: { name: "Insights: SEO Report Agent", description: "Gathers each owned website's SEO Report once a month from every section's saved figures for the last 30 days, then hands them to the Head of Strategy, who writes the summary. Never asks Google." },
};

/** Descriptions Hakken wrote and has since reworded: one still held word for word is brought up to date. */
export const EARLIER_DESCRIPTIONS: Partial<Record<InsightsRole, readonly string[]>> = {
  // Until 9 December 2026 the Topical Authority specialist mapped each topic and read every Reading room article whole.
  INSIGHTS_TOPICAL_AUTHORITY: [
    // For part of 9 December 2026, when each topic's page had a brief.
    "Writes what to do in each group of topics, and the brief for each topic's page, against the tracked websites' pages. Code sorts the keywords into topics first. It learns topical authority from the wiki: tick Teaches the agents on a Reading room article to teach it.",
    // Until 9 December 2026, when What to do moved from each topic to each group.
    "Writes what to do on each topic and a brief for each page, against the tracked websites' pages. Code sorts the keywords into topics first. It learns topical authority from the wiki: tick Teaches the agents on a Reading room article to teach it.",
    "Maps a topic's keywords into subtopics, picks the main page and the page for each subtopic, and writes what to do against the tracked websites' pages. Reads every article in the Reading room's Topical Authority topic each time it works, so a new article there teaches it.",
    "Maps a topic's keywords into subtopics, picks the main page and the page for each subtopic, and writes what to do against the tracked websites' pages. Reads the Reading room's Topical Authority articles each time it works, so a new article there teaches it.",
  ],
};

/**
 * The Topical Authority specialist's spend limit for one topic's advice, as first made: changed in Admin → Agents. It
 * reads every Reading room article on the subject twice a run (topical-authority-agent-2026-12-06.md).
 */
export const TOPICAL_LIMIT_USD = 3;

/** The SEO Report Agent's spend limit for one website's report, as first made: changed in Admin → Agents. It writes one summary, asked again at most twice. */
export const SEO_REPORT_LIMIT_USD = 1;

/** The Head of Strategy's spend limit for one website's run, as first made: changed in Admin → Agents (I18). */
export const LEAD_LIMIT_USD = 2;
