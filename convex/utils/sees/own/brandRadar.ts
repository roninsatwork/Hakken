import { isNumber, isRow, partWithFacts, rowsOf, type OwnFound, type Row } from "./shared";
import { VISIBILITY_OWN } from "./visibility";

// ===========================================================================================================================
// Brand radar's pages in Generative Search (brand-radar-generative-search-plan-2026-11-26.md, step 5). The Overview,
// Websites AI cites, a question and a website keep the rules they had in Visibility: the same figures reach them, as the
// page hands them in. AI Overview gaps, a page AI cites and a search's own page had none, so they get theirs here. Each
// picks its biggest things: the searches whose AI Overview cites others, the rival cited most, the questions a page is
// cited for, and who the AI Overview cites at the top of a search. Every rule runs on every period in
// `brandRadarPeriods.test.ts`.
// ===========================================================================================================================

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);
/** A day as the panel says it: "20 October", never "2026-10-20". */
const dayWords = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

// ---------------------------------------------------------------------------------------------------------------------------
// AI Overview gaps (`brand-radar/gaps`): each tracked search's AI Overview at its newest check, summed by the page
// (`eyeData/brandRadar.ts`, `gapsSeen`), as the eye cuts its lists to their first rows.
// ---------------------------------------------------------------------------------------------------------------------------

const partIn = (data: Row, name: string): Row => (isRow(data[name]) ? (data[name] as Row) : {});
const count = (row: Row, field: string): number | null => (isNumber(row[field]) ? (row[field] as number) : null);

/**
 * The searches whose AI Overview cites others, of those showing one (the headline); the ones in Google's top 10 among
 * them; the website it cites most in your place; the gap searched most; and the share of your searches showing an AI
 * Overview at all.
 */
function gapsFindings(data: Row): OwnFound[] {
  const gaps = partIn(data, "gaps");
  const withBox = count(gaps, "withBox");
  const others = count(gaps, "citesOthers");
  if (!withBox || others === null) return [];
  const found: OwnFound[] = [];
  const ofOthers = { of: "the searches where it cites others" };
  found.push(partWithFacts("aiOverview", "Searches where the AI Overview cites others", "overviewSearches", others, withBox, 3, { of: "your searches showing an AI Overview" }));
  const topTen = count(gaps, "topTenOthers") ?? 0;
  if (topTen > 0 && others > 0) found.push(partWithFacts("topTen", "Searches in Google's top 10 where it cites others", "citingOthers", topTen, others, 2.5, ofOthers));
  const most = rowsOf(data.citedInstead).find((row) => text(row.name) && isNumber(row.searches));
  if (most && others > 0) found.push(partWithFacts("cited", text(most.name)!, "citingOthers", most.searches as number, others, 2, ofOthers));
  const biggest = rowsOf(data.biggestGaps).find((row) => text(row.name) && isNumber(row.volume) && (row.volume as number) > 0);
  const searched = count(gaps, "othersSearched") ?? 0;
  if (biggest && searched > 0) {
    found.push(partWithFacts("search", text(biggest.name)!, "citingOthersVolume", biggest.volume as number, searched, 1.8, { of: "the monthly searches where it cites others" }));
  }
  const tracked = count(gaps, "searches") ?? 0;
  if (tracked > 0) found.push(partWithFacts("withBox", "Searches showing an AI Overview", "searchesTracked", withBox, tracked, 1.2));
  return found;
}

// ---------------------------------------------------------------------------------------------------------------------------
// A page AI cites (`brand-radar/page`): the Brand radar questions it's cited for, summed by the page (`pageSeen`).
// ---------------------------------------------------------------------------------------------------------------------------

/**
 * Its question searched most, of the monthly searches of all it's cited for (the headline); the questions where the AI
 * Overview named you; those where it cites one of your pages too; and the biggest question that doesn't name you.
 */
function pageFindings(data: Row): OwnFound[] {
  const page = partIn(data, "page");
  const questions = count(page, "questions");
  const searched = count(page, "searched") ?? 0;
  if (!questions) return [];
  const found: OwnFound[] = [];
  const ofQuestions = { of: "the questions it's cited for" };
  const ranked = rowsOf(data.questions).filter((row) => text(row.name) && isNumber(row.volume));
  const ofSearched = { of: "the monthly searches of the questions it's cited for" };
  if (ranked[0] && searched > 0) found.push(partWithFacts("question", text(ranked[0].name)!, "searchedMonthly", ranked[0].volume as number, searched, 3, ofSearched));
  found.push(partWithFacts("namedYou", "Questions where the AI Overview named you", "citedQuestions", count(page, "namedYou") ?? 0, questions, 2, ofQuestions));
  if (page.kind !== "YOURS") found.push(partWithFacts("yourPage", "Questions where it cites one of your pages too", "citedQuestions", count(page, "yourPage") ?? 0, questions, 1.8, ofQuestions));
  const missing = rowsOf(data.notNamed).find((row) => text(row.name) && isNumber(row.volume));
  const missingSearched = count(page, "notNamedSearched") ?? 0;
  if (missing && missingSearched > 0 && text(missing.name) !== text(ranked[0]?.name)) {
    found.push(partWithFacts("notNamed", text(missing.name)!, "searchedMonthly", missing.volume as number, missingSearched, 1.5, { of: "the monthly searches of the questions that don't name you" }));
  }
  if (ranked[1] && searched > 0) found.push(partWithFacts("second", text(ranked[1].name)!, "searchedMonthly", ranked[1].volume as number, searched, 1.2, ofSearched));
  return found;
}

// ---------------------------------------------------------------------------------------------------------------------------
// One of your tracked searches (`brand-radar/search`): Google's results and its AI Overview at the newest check, summed by
// the page (`searchSeen`).
// ---------------------------------------------------------------------------------------------------------------------------

/**
 * Your rivals among the websites the AI Overview cites (the headline); the cited websites also in Google's top 10; those
 * cited since the check before; each rival it cites; and the websites in the top 10 it leaves out.
 */
function searchFindings(data: Row): OwnFound[] {
  const search = partIn(data, "search");
  const keyword = text(search.name);
  const cites = count(search, "cites");
  if (!keyword || search.overview !== true || !cites) return [];
  const found: OwnFound[] = [];
  const ofCites = { of: `the websites the AI Overview cites for ${keyword}` };
  found.push(partWithFacts("rivals", "Your tracked websites", "overviewCites", count(search, "rivalsCited") ?? 0, cites, 3, ofCites));
  found.push(partWithFacts("inResults", "Cited websites in Google's top 10", "overviewCites", count(search, "citedInTopTen") ?? 0, cites, 2, ofCites));
  const fresh = count(search, "newSinceBefore");
  const day = text(search.checkedBefore);
  if (fresh !== null && day) found.push(partWithFacts("new", `New since ${dayWords(day)}`, "overviewCites", fresh, cites, 1.6, ofCites));
  for (const rival of rowsOf(data.cited).filter((row) => row.rival === 1 && text(row.name)).slice(0, 2)) {
    found.push(partWithFacts("rival", text(rival.name)!, "overviewCites", 1, cites, 1.4, ofCites));
  }
  const topTen = count(search, "topTen") ?? 0;
  if (topTen > 0) found.push(partWithFacts("leftOut", "Top 10 websites it doesn't cite", "topTenResults", count(search, "topTenLeftOut") ?? 0, topTen, 1.1, { of: `Google's top 10 for ${keyword}` }));
  return found;
}

const visibility = (key: string) => (data: Row): OwnFound[] => VISIBILITY_OWN[key]?.find(data) ?? [];

/** Joined into the page rules (`pageOwnFindings.ts`). */
export const BRAND_RADAR_OWN: Readonly<Record<string, { general: boolean; find: (data: Row) => OwnFound[] }>> = {
  "generativeSearch.brandRadar": { general: false, find: visibility("visibility.radarOverview") },
  "generativeSearch.brandRadarWebsites": { general: false, find: visibility("visibility.radarSources") },
  "generativeSearch.brandRadarGaps": { general: false, find: gapsFindings },
  "generativeSearch.brandRadarQuestion": { general: false, find: visibility("visibility.question") },
  "generativeSearch.brandRadarWebsite": { general: false, find: visibility("visibility.website") },
  "generativeSearch.brandRadarPage": { general: false, find: pageFindings },
  "generativeSearch.brandRadarSearch": { general: false, find: searchFindings },
};
