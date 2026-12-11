import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";
import { changedPages, firstToDo, percentOf, planMonths, searchesOf, toImprove, toWrite, youHave, type MapPageRow, type MapsModel } from "./mapsModel";

/**
 * The short figures a Topical Maps page hands its eye (findings in `convex/utils/sees/own/insightsMaps.ts`). Each is worked
 * out from the same model the page draws from, so a figure the eye names is the one on the screen. Lists are cut to the
 * few that matter, the most searched first.
 */

const MOST_ROWS = 8;
const KIND_WORDS = { SELLS: "sells", GUIDE: "guide", CASE_STUDY: "caseStudy" } as const;
const STATUS_WORDS = { HAVE: "youHaveIt", IMPROVE: "toImprove", WRITE: "toWrite" } as const;
const mostSearched = (rows: readonly MapPageRow[]) => [...rows].sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1)).slice(0, MOST_ROWS);
const pageRow = (row: MapPageRow, topic = true) => ({
  name: row.name, ...(topic ? { keyTopic: row.topic } : {}), kind: KIND_WORDS[row.kind], status: STATUS_WORDS[row.status], searches: row.volume,
  ...(row.place !== null ? { place: row.place } : {}), ...(row.month ? { month: row.month } : {}),
});

/** The pages counted: how many, how many you have and need work, to write and the searches a month for those to write. */
function counts(rows: readonly MapPageRow[]) {
  const write = toWrite(rows);
  return {
    pages: rows.length,
    searches: searchesOf(rows),
    pagesYouHave: youHave(rows).length,
    pagesToImprove: toImprove(rows).length,
    pagesToWrite: write.length,
    searchesToWrite: searchesOf(write),
    guidesToWrite: write.filter((row) => row.kind === "GUIDE").length,
    caseStudiesToWrite: write.filter((row) => row.kind === "CASE_STUDY").length,
    changedByYou: changedPages(rows).length,
  };
}

/** Topical Maps and Every page: the website's whole map, its key topics and the pages most worth doing. */
export function mapsEyeData(model: MapsModel) {
  return {
    website: model.host,
    keyTopics: model.topics.length,
    searchesYouCoverPercent: percentOf(model.cover),
    pagesAMonth: model.pace,
    ...counts(model.pages),
    topics: [...model.topics].sort((a, b) => b.writeSearches - a.writeSearches).slice(0, MOST_ROWS)
      .map((topic) => ({ name: topic.name, searchesYouCoverPercent: percentOf(topic.cover), pages: topic.pages, pagesYouHave: topic.have, pagesToImprove: topic.improve, pagesToWrite: topic.write, searchesToWrite: topic.writeSearches })),
    pagesToWriteList: mostSearched(toWrite(model.pages)).map((row) => pageRow(row)),
    pagesToImproveList: mostSearched(toImprove(model.pages)).map((row) => pageRow(row)),
  };
}

/** A key topic's map: how much it covers, its pages, the first in its plan and those most worth writing. */
export function topicEyeData(model: MapsModel, groupKey: string) {
  const rows = model.pages.filter((row) => row.groupKey === groupKey);
  const topic = model.topics.find((each) => each.key === groupKey);
  const covers = model.covers.filter((each) => each.groupKey === groupKey).sort((a, b) => a.month.localeCompare(b.month));
  return {
    website: model.host,
    keyTopic: topic?.name ?? groupKey,
    searchesYouCoverPercent: percentOf(topic?.cover ?? null),
    coverByMonth: covers.map((each) => ({ month: each.month, percent: Math.round(each.share * 100) })),
    ...counts(rows),
    firstInPlan: firstToDo(rows, 3).map((row) => pageRow(row, false)),
    pagesToWriteList: mostSearched(toWrite(rows)).map((row) => pageRow(row, false)),
    pagesToImproveList: mostSearched(toImprove(rows)).map((row) => pageRow(row, false)),
  };
}

/** A key topic's plan: its months, the pages in each and the searches they reach. */
export function planEyeData(model: MapsModel, groupKey: string) {
  const rows = model.pages.filter((row) => row.groupKey === groupKey && row.month);
  const months = planMonths(rows);
  const topic = model.topics.find((each) => each.key === groupKey);
  return {
    website: model.host,
    keyTopic: topic?.name ?? groupKey,
    pagesAMonthForTheWebsite: model.pace,
    pagesInPlan: rows.length,
    pagesToWrite: toWrite(rows).length,
    pagesToImprove: toImprove(rows).length,
    months: months.length,
    firstMonth: months[0] ?? null,
    lastMonth: months.at(-1) ?? null,
    searchesItReaches: searchesOf(rows),
    byMonth: months.slice(0, 12).map((month) => {
      const done = rows.filter((row) => row.month === month);
      return { month, pages: done.length, searches: searchesOf(done), names: done.slice(0, 6).map((row) => row.name) };
    }),
  };
}

type LinkRead = FunctionReturnType<typeof api.topicalMapScreens.mapLinks>[number];

/** A key topic's links: how many it needs, how many the website has and the pages that need the most. */
export function linksEyeData(model: MapsModel, groupKey: string, links: readonly LinkRead[]) {
  const rows = model.pages.filter((row) => row.groupKey === groupKey);
  const pageOf = new Map(rows.map((row) => [row.key, row]));
  const topic = model.topics.find((each) => each.key === groupKey);
  const toAdd = links.filter((link) => !link.have);
  const needs = rows.map((row) => ({ row, into: links.filter((link) => link.to === row.key) }))
    .filter((each) => each.into.length > 0)
    .sort((a, b) => b.into.length - a.into.length || (b.row.volume ?? 0) - (a.row.volume ?? 0))
    .slice(0, MOST_ROWS);
  return {
    website: model.host,
    keyTopic: topic?.name ?? groupKey,
    linksNeeded: links.length,
    linksYouHave: links.length - toAdd.length,
    linksToAdd: toAdd.length,
    linksToAddOnPagesToWrite: toAdd.filter((link) => pageOf.get(link.from)?.status === "WRITE").length,
    linksToAddBetweenPagesYouHave: toAdd.filter((link) => pageOf.get(link.from)?.status !== "WRITE" && pageOf.get(link.to)?.status !== "WRITE").length,
    pagesNeedingMost: needs.map(({ row, into }) => ({ name: row.name, status: STATUS_WORDS[row.status], linksIn: into.length, linksInYouHave: into.filter((link) => link.have).length })),
  };
}

type MapPageRead = NonNullable<FunctionReturnType<typeof api.topicalMapScreens.mapPage>>;

/** A page of the map: its status, its searches and your place for each, its plan month, the pages under it, its links and its brief. */
export function pageEyeData(read: MapPageRead, model: MapsModel) {
  const nameOf = new Map(model.pages.filter((row) => row.groupKey === read.topic.key).map((row) => [row.key, row.name]));
  return {
    website: read.host,
    page: read.page.name,
    keyTopic: read.topic.name,
    kind: KIND_WORDS[read.page.kind],
    status: STATUS_WORDS[read.page.status],
    yourPage: read.page.status !== "WRITE" ? read.page.page : null,
    closestPage: read.page.status === "WRITE" ? read.page.page : null,
    sendsReadersTo: read.page.feeds ? (nameOf.get(read.page.feeds) ?? null) : null,
    setByYou: read.page.from === "PERSON",
    searchesAMonth: read.page.volume,
    mainSearch: read.page.mainSearch,
    searches: read.searches.length,
    // With no Search Console, the place is unknown, not none.
    searchesShownFor: read.searchConsole ? read.page.shown : null,
    yourPlace: read.page.place,
    placeByMonth: read.places,
    inPlan: read.page.month,
    pagesUnder: read.under.length,
    pagesUnderToWrite: read.under.filter((row) => row.status === "WRITE").length,
    linksIn: read.into.length,
    linksInYouHave: read.into.filter((link) => link.have).length,
    linksOut: read.out.length,
    linksOutYouHave: read.out.filter((link) => link.have).length,
    linksToAdd: [
      ...read.into.filter((link) => !link.have).map((link) => ({ from: nameOf.get(link.from) ?? link.from, to: read.page.name, words: link.words })),
      ...read.out.filter((link) => !link.have).map((link) => ({ from: read.page.name, to: nameOf.get(link.to) ?? link.to, words: link.words })),
    ].slice(0, MOST_ROWS),
    brief: read.brief ? { who: read.brief.who, headings: read.brief.headings, change: read.brief.change, questions: read.brief.questions.slice(0, 5) } : null,
    searchesList: [...read.searches].sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1)).slice(0, MOST_ROWS)
      .map((each) => ({ name: each.search, searches: each.volume, place: each.place })),
  };
}
