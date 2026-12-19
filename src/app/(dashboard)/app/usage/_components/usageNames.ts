import type { CreditKind, CreditSection } from "@/convex/creditKinds";

/**
 * What Usage calls the sections and the eye's pages (docs/plans/active/usage-for-clients-plan-2026-11-23.md):
 * "can we use the names like insights - visibility, search console and google analytics". A page the eye was pressed
 * on goes by its own section menu's name where it has one, so Usage and the menu never say it two ways; a page with no
 * menu item of its own, such as one keyword's, has a name in `usage.screens`.
 */

/** The sections in the order By work lists them when two used the same credits. */
export const SECTION_ORDER: readonly CreditSection[] = [
  "searchConsole", "googleAnalytics", "visibility", "generativeSearch", "insights", "dashboard", "bingWebmaster", "clarity",
  "assistant", "mcp", "hakkenTasks", "keywordResearch",
];

/** Sections whose every charge is a press of the eye: By work counts their presses and pages. */
export const EYE_SECTIONS: ReadonlySet<CreditSection> = new Set(["searchConsole", "googleAnalytics", "generativeSearch", "insights", "dashboard", "bingWebmaster", "clarity"]);

/** The section a kind of work counts under, for an old By work address (`?kind=`). The eye's depends on its page. */
export function sectionOfKind(kind: CreditKind): CreditSection | null {
  switch (kind) {
    case "rankings":
    case "backlinks":
    case "siteAudit":
      return "visibility";
    // The AI answers are Generative Search's since Brand radar moved there, as `sectionOfWork` says (26 November 2026).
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
    case "sees":
    case "autoClassify":
    case "autoSetup":
    case "keyTopics":
      return null;
  }
}

/** Each section menu's names, by the first part of the eye's screen key. */
const MENUS: Record<string, string> = {
  searchConsole: "searchConsole.menu",
  googleAnalytics: "googleAnalytics.menu",
  bing: "bingWebmaster.menu",
  clarity: "clarity.menu",
  insights: "insights.menu.pages",
  visibility: "sites.menu.pages",
  generativeSearch: "generativeSearch.menu.pages",
};

/** The eye's pages with no menu item of their own: named in `usage.screens`. */
export const OWN_SCREEN_NAMES: readonly string[] = [
  "clarity.page", "bing.keyword", "bing.page", "dashboard.home",
  "googleAnalytics.event", "googleAnalytics.channelsPage", "googleAnalytics.channelPage", "googleAnalytics.channel",
  "googleAnalytics.landing", "googleAnalytics.landingPage", "googleAnalytics.page", "googleAnalytics.conversionPages",
  "googleAnalytics.trackingHealthCheck", "googleAnalytics.visitorGroup", "googleAnalytics.campaign", "googleAnalytics.pageSource",
  "insights.thisWeek", "insights.yourMonth", "insights.report", "insights.finding", "insights.enquiriesSource",
  "insights.cannibalisationGroup", "insights.leaderboards", "insights.leaderboard", "insights.pageReview",
  "insights.trackRecord", "insights.findingsSection", "insights.strategyService",
  "searchConsole.record", "searchConsole.keyword", "searchConsole.page", "searchConsole.indexingReason",
  "visibility.keywords", "visibility.keywordRecord", "visibility.keywordsBandsMoved",
  "visibility.pageRecord", "visibility.competitors", "visibility.competitorsRival", "visibility.competitorsWebsite", "visibility.aiShare",
  "visibility.reviews", "visibility.audit", "visibility.backlinksDomain", "visibility.backlinksLink",
  "visibility.business", "visibility.question", "visibility.website", "visibility.review",
];

/**
 * Where an eye page's name is kept, as a message key from the root: `usage.screens.<section>_<page>` for a page with
 * no menu item, else its section menu's item. A conversion's own page (`googleAnalytics.event:purchase`) is the event
 * page's. Null for a key nothing names: a page since taken out.
 */
export function screenNameKey(screen: string): string | null {
  const key = screen.split(":")[0];
  if (OWN_SCREEN_NAMES.includes(key)) return `usage.screens.${key.replace(".", "_")}`;
  const [section, page] = key.split(".");
  const menu = MENUS[section];
  return menu && page ? `${menu}.${page}` : null;
}
