import { measureWords } from "../measures";
import { firstOfEachList, isNumber, partWithFacts, rowsOf, type OwnFound, type Row } from "./shared";

/**
 * Topical Maps' own findings (topical-maps-build-plan-2026-12-10.md, step 7; topical-maps-full-map-plan-2026-12-11.md, step 9).
 * A map is made once a month and its pages have no date menu, so nothing here is set against a span before. Each reads the
 * short figures its page hands the eye (`mapsEye.ts` in the Topical Maps screens), never the build: how many of the map's
 * pages the website has and how many need work, where the searches for the pages to write are, and the guides and case
 * studies still to write. A key topic's plan reads its months, and its links page the links the map needs. A page of the map
 * reads its searches, its place on Google, its month in the plan and its links.
 */

/** The most findings a page gives: one from each list, the biggest first. */
const MOST = 8;
/** Searches a month a page to write must have before it's worth naming. */
const SEARCHES_LEAST = 50;
/** A key topic needs this many pages on its map before its share is worth saying. */
const PAGES_LEAST = 3;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "2027-06" as "June 2027", as the plan's boxes say it. */
const monthWords = (month: unknown): string | null => {
  const [year, at] = typeof month === "string" ? month.split("-").map(Number) : [];
  return year && at && MONTHS[at - 1] ? `${MONTHS[at - 1]} ${year}` : null;
};

const num = (value: unknown): number | null => (isNumber(value) ? value : null);
const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);

/** The row with the most of a figure, at or above the least, or null. */
function most(rows: readonly Row[], field: string, least = 1): Row | null {
  let best: Row | null = null;
  for (const row of rows) {
    const value = num(row[field]);
    if (value !== null && value >= least && text(row.name) && (!best || value > (num(best[field]) ?? 0))) best = row;
  }
  return best;
}

/**
 * A part of a whole, said where both are there and the part is something: "Pages you have: 41 of the 96 pages on the map".
 * Always out of its whole by name, as the boxes on the page count it, never "the list's" share.
 */
function part(list: string, name: string | null, measure: string, value: number | null, whole: number | null, weight: number, of?: string): OwnFound | null {
  if (!name || value === null || whole === null || value <= 0 || whole <= 0) return null;
  return partWithFacts(list, name, measure, value, whole, weight + value / whole, { of: of ?? `the ${whole} ${measureWords(measure)}` });
}

/** The key topic whose map you have least of, or most of: its pages you have out of its map's. */
function topicShare(rows: readonly Row[], way: "least" | "most", weight: number): OwnFound | null {
  let best: { row: Row; share: number } | null = null;
  for (const row of rows) {
    const pages = num(row.pages);
    const have = num(row.pagesYouHave);
    if (pages === null || have === null || pages < PAGES_LEAST || !text(row.name)) continue;
    const share = have / pages;
    if (!best || (way === "least" ? share < best.share : share > best.share)) best = { row, share };
  }
  if (!best) return null;
  const name = text(best.row.name) ?? "";
  const have = num(best.row.pagesYouHave) ?? 0;
  if (way === "most" && have === 0) return null;
  const pages = num(best.row.pages) ?? 0;
  // "Pages you have on Mobile apps: 4 of the 11 pages on its map", never "of all the pages on the map".
  return partWithFacts(way === "least" ? "topicLeastHave" : "topicMostHave", `Pages you have on ${name}`, "topicMapPages", have, pages, weight + (way === "least" ? 1 - best.share : best.share), { of: `the ${pages} pages on its map` });
}

/** Topical Maps, Every page and a key topic's map: the pages on it, those to write and those you have. */
export function mapsFindings(data: Row): OwnFound[] {
  if (!text(data.website)) return [];
  const pages = num(data.pages);
  const write = num(data.pagesToWrite);
  const searchesToWrite = num(data.searchesToWrite);
  const toWrite = rowsOf(data.pagesToWriteList);
  const toImprove = rowsOf(data.pagesToImproveList);
  const topics = rowsOf(data.topics);
  const topWrite = most(toWrite, "searches", SEARCHES_LEAST);
  const topImprove = most(toImprove, "searches");
  const topTopic = most(topics, "searchesToWrite", SEARCHES_LEAST);
  const have = num(data.pagesYouHave);
  const cover = num(data.searchesYouCoverPercent);
  const headline = part("pagesYouHave", "Pages you have", "mapPages", have, pages, 3);
  const found: Array<OwnFound | null> = [
    // The headline: the pages on the map the website has, with the share of its searches Google shows you on its first page.
    headline && cover !== null
      ? { ...headline, facts: [...headline.facts, { key: "cover", value: cover, unit: "percent" as const, label: "searches a month on the map where Google shows you on its first page" }] }
      : headline,
    part("pagesToImprove", "Pages to improve", "pagesYouHave", num(data.pagesToImprove), have, 1.7, have !== null ? `the ${have} pages you have` : undefined),
    part("pageMostToImprove", text(topImprove?.name), "mapSearches", num(topImprove?.searches), num(data.searches), 1.4),
    part("topicMostToWrite", text(topTopic?.name), "searchesToWrite", num(topTopic?.searchesToWrite), searchesToWrite, 2),
    part("pageMostToWrite", text(topWrite?.name), "searchesToWrite", num(topWrite?.searches), searchesToWrite, 1.8),
    part("searchesToWrite", "Searches for pages to write", "mapSearches", searchesToWrite, num(data.searches), 1.5),
    topicShare(topics, "least", 1.6),
    part("guidesToWrite", "Guides to write", "pagesToWrite", num(data.guidesToWrite), write, 1.3),
    part("caseStudiesToWrite", "Case studies to write", "pagesToWrite", num(data.caseStudiesToWrite), write, 1.2),
    topicShare(topics, "most", 1),
    part("changedByYou", "Pages you changed yourself", "mapPages", num(data.changedByYou), pages, 0.6),
  ];
  return firstOfEachList(found.filter((one): one is OwnFound => one !== null).sort((a, b) => b.score - a.score), MOST);
}

/** A key topic's plan: the pages to write and improve in it, its first month and the month that reaches most. */
export function mapPlanFindings(data: Row): OwnFound[] {
  const name = text(data.keyTopic);
  if (!name || !text(data.website)) return [];
  const pages = num(data.pagesInPlan);
  const searches = num(data.searchesItReaches);
  const byMonth = rowsOf(data.byMonth);
  const first = byMonth[0];
  const biggest = byMonth.reduce<Row | null>((best, row) => ((num(row.searches) ?? 0) > (num(best?.searches) ?? 0) ? row : best), null);
  const named = (row: Row | undefined | null, words: (month: string) => string) => {
    const month = monthWords(row?.month);
    return month ? words(month) : null;
  };
  const toWrite = part("planToWrite", "Pages to write", "planPages", num(data.pagesToWrite), pages, 3, pages !== null ? `the ${pages} pages in your plan` : undefined);
  const months = num(data.months);
  const pace = num(data.pagesAMonthForTheWebsite);
  const found: Array<OwnFound | null> = [
    // The headline: the pages in the plan still to write, out of every page in it, with the months it takes at the website's pace.
    toWrite
      ? {
          ...toWrite,
          facts: [
            ...toWrite.facts,
            ...(months !== null ? [{ key: "months", value: months, unit: "count" as const, label: "months your plan takes" }] : []),
            ...(pace !== null ? [{ key: "pace", value: pace, unit: "count" as const, label: "pages a month across your website" }] : []),
          ],
        }
      : null,
    part("planToImprove", "Pages to improve", "planPages", num(data.pagesToImprove), pages, 2, pages !== null ? `the ${pages} pages in your plan` : undefined),
    part("planFirstMonth", named(first, (month) => `Pages in ${month}`), "planPages", num(first?.pages), pages, 1.8, pages !== null ? `the ${pages} pages in your plan` : undefined),
    part("planFirstSearches", named(first, (month) => `Searches the pages in ${month} reach`), "planSearches", num(first?.searches), searches, 1.6),
    biggest !== first ? part("planBiggestMonth", named(biggest, (month) => `Searches the pages in ${month} reach`), "planSearches", num(biggest?.searches), searches, 1.5) : null,
  ];
  return firstOfEachList(found.filter((one): one is OwnFound => one !== null).sort((a, b) => b.score - a.score), MOST);
}

/** A key topic's links: the links the website has, those to add and where, and the pages that need the most. */
export function mapLinksFindings(data: Row): OwnFound[] {
  if (!text(data.keyTopic) || !text(data.website)) return [];
  const needed = num(data.linksNeeded);
  const toAdd = num(data.linksToAdd);
  const pages = rowsOf(data.pagesNeedingMost);
  const [top, next] = [...pages].sort((a, b) => (num(b.linksIn) ?? 0) - (num(a.linksIn) ?? 0));
  const into = (row: Row | undefined, list: string, weight: number) => {
    const name = text(row?.name);
    return name ? part(list, `Links to ${name}`, "mapLinks", num(row?.linksIn), needed, weight) : null;
  };
  const found: Array<OwnFound | null> = [
    // The headline: the links the map needs that the website has.
    part("linksYouHave", "Links you have", "mapLinks", num(data.linksYouHave), needed, 3),
    part("linksToAdd", "Links to add", "mapLinks", toAdd, needed, 2),
    part("linksOnPagesToWrite", "Links to add on pages still to write", "linksToAdd", num(data.linksToAddOnPagesToWrite), toAdd, 1.8),
    part("linksBetweenPagesYouHave", "Links to add between pages you have", "linksToAdd", num(data.linksToAddBetweenPagesYouHave), toAdd, 1.7),
    into(top, "linksIntoMost", 1.6),
    into(next, "linksIntoNext", 1.4),
  ];
  return firstOfEachList(found.filter((one): one is OwnFound => one !== null).sort((a, b) => b.score - a.score), MOST);
}

/** A page of the map: its searches and where Google shows you for each, its place, its month in the plan and its links. */
export function mapPageFindings(data: Row): OwnFound[] {
  const page = text(data.page);
  if (!page || !text(data.website)) return [];
  const searches = rowsOf(data.searchesList);
  const volume = num(data.searchesAMonth);
  const top = most(searches, "searches");
  const placed = searches.filter((row) => num(row.place) !== null);
  const missed = most(searches.filter((row) => num(row.place) === null), "searches");
  // The search Google shows you highest for, beside the most searched: a second search worth naming, never the same one twice.
  const best = [...placed].sort((a, b) => (num(a.place) ?? 0) - (num(b.place) ?? 0)).find((row) => row !== top);
  const bestPlace = best ? num(best.place) : null;
  const place = num(data.yourPlace);
  const count = num(data.searches);
  const shown = num(data.searchesShownFor);
  // Searches second only to the most searched, for a page whose searches Google shows the website for none of.
  const next = [...searches].sort((a, b) => (num(b.searches) ?? 0) - (num(a.searches) ?? 0)).find((row) => row !== top && (num(row.searches) ?? 0) > 0);
  const linksIn = num(data.linksIn);
  const linksOut = num(data.linksOut);
  const inToAdd = linksIn !== null && num(data.linksInYouHave) !== null ? linksIn - (num(data.linksInYouHave) ?? 0) : null;
  const outToAdd = linksOut !== null && num(data.linksOutYouHave) !== null ? linksOut - (num(data.linksOutYouHave) ?? 0) : null;
  // The headline: the searches it's for that Google shows the website for, with its place on Google. Where it shows for none,
  // as for most pages to write, the searches it doesn't show for: every one of them.
  const headline = shown !== null && shown > 0
    ? part("shownFor", "Searches Google showed you for", "pageSearches", shown, count, 3)
    : part("notShownFor", "Searches Google didn't show you for", "pageSearches", shown !== null && count !== null ? count - shown : null, count, 3);
  const found: Array<OwnFound | null> = [
    headline && place !== null
      ? { ...headline, facts: [...headline.facts, { key: "place", value: place, unit: "score" as const, label: `${page}: your average place on Google` }] }
      : headline,
    part("topSearch", text(top?.name), "volume", num(top?.searches), volume, 2),
    missed !== top ? part("missedSearch", text(missed?.name), "volume", num(missed?.searches), volume, 1.6) : null,
    best && bestPlace !== null && text(best.name) && num(best.searches) && volume
      ? partWithFacts("bestPlaced", text(best.name) ?? "", "volume", num(best.searches) ?? 0, volume, 1.4 + 1 / bestPlace, {
          of: `the ${volume} ${measureWords("volume")}`,
          extra: [{ key: "place", value: bestPlace, unit: "score", label: `${text(best.name)}: your average place on Google` }],
        })
      : part("nextSearch", text(next?.name), "volume", num(next?.searches), volume, 1.5),
    part("underToWrite", "Pages under it to write", "pagesUnder", num(data.pagesUnderToWrite), num(data.pagesUnder), 1.3, `the pages under ${page}`),
    part("linksInYouHave", "Links to this page you have", "pageLinksIn", num(data.linksInYouHave), linksIn, 1.25),
    part("linksInToAdd", "Links to this page to add", "pageLinksIn", inToAdd, linksIn, 1.2),
    part("linksOutYouHave", "Links from this page you have", "pageLinksOut", num(data.linksOutYouHave), linksOut, 1.15),
    part("linksOutToAdd", "Links from this page to add", "pageLinksOut", outToAdd, linksOut, 1.1),
  ];
  return firstOfEachList(found.filter((one): one is OwnFound => one !== null).sort((a, b) => b.score - a.score), MOST);
}
