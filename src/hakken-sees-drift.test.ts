import path from "path";
import { describe, expect, test } from "vitest";
import en from "@/messages/en.json";
import it from "@/messages/it.json";
import { readRepoFile, relativePath, repoRoot, walkFiles } from "./test/driftUtils";

/**
 * Every Visibility screen opens with What Hakken sees (docs/plans/active/
 * discovery-detail-and-hakken-sees-plan.md DS4; Anthony, 2026-10-10: "do we
 * need to add the what hakken sees across the entire discovery section — i
 * think its a good idea — so its not just these screens"): every page in a
 * website's menu, every record and detail screen, the Websites list and
 * Keyword research. Only forms carry none.
 *
 * And every Search Console and Google Analytics screen where it makes sense
 * (search-console-volatility-plan.md §8, HS8; Anthony, 2026-10-10: "if a
 * screen in Visibility, Search Console or Analytics is missing a What Hakken
 * sees we need to add it where it makes sense"), so a new screen without one
 * fails here. Where it does not: below, each with its reason.
 */
const ROOTS = [
  "src/app/(dashboard)/app/sites",
  "src/app/(dashboard)/app/keyword-research",
  "src/app/(dashboard)/app/search-console",
  "src/app/(dashboard)/app/analytics",
  // Bing Webmaster (bing-webmaster-plan.md §6): every screen but its connection.
  "src/app/(dashboard)/app/bing-webmaster",
  // Generative Search (generative-search-mentions-plan-2026-11-24.md, G6): every website's screen.
  "src/app/(dashboard)/app/generative-search",
];

/** Screens with no box, and why: a form has nothing to say about a field; the rest say it another way. */
const FORMS = new Set([
  "src/app/(dashboard)/app/keyword-research/lists/[listId]/rename/page.tsx",
  "src/app/(dashboard)/app/keyword-research/lists/new/page.tsx",
  // Generative Search's pages with fields: add or change a search, add or change a tracked question
  // (clients-make-their-own-changes-plan-2026-12-05.md). Each is a form over the list it opens from, which has the eye.
  "src/app/(dashboard)/app/generative-search/[siteId]/fan-out/add/page.tsx",
  "src/app/(dashboard)/app/generative-search/[siteId]/fan-out/change/page.tsx",
  "src/app/(dashboard)/app/generative-search/[siteId]/tracked/add/page.tsx",
  "src/app/(dashboard)/app/generative-search/[siteId]/tracked/change/page.tsx",
  // Visibility's pages with fields: add a search, track a website and compare one with another of yours
  // (clients-mix-build-plan-2026-12-05.md). Each is a form over the list it opens from, which has the eye.
  "src/app/(dashboard)/app/sites/[siteId]/keywords/tracked/add/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/competitors/track/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/competitors/move/page.tsx",
  // Search Console's connection: a setting, with nothing in its figures to advise on.
  "src/app/(dashboard)/app/search-console/[siteId]/connection/page.tsx",
  // Bing Webmaster's connection, the same.
  "src/app/(dashboard)/app/bing-webmaster/[siteId]/connection/page.tsx",
  // Google Analytics' connection, the same (Anthony, 2026-10-31: connection pages carry no box).
  "src/app/(dashboard)/app/analytics/[siteId]/connection/page.tsx",
  // The websites lists: a list of the company's websites, not one website's figures (Anthony, 2026-11-03: "We dont
  // need the eye on non website data related pages").
  "src/app/(dashboard)/app/search-console/page.tsx",
  "src/app/(dashboard)/app/bing-webmaster/page.tsx",
  "src/app/(dashboard)/app/analytics/page.tsx",
  "src/app/(dashboard)/app/generative-search/page.tsx",
  // Google Analytics' Tracking health and a check's own screen: the tracking's setup, not the website's figures (the
  // same decision).
  "src/app/(dashboard)/app/analytics/[siteId]/tracking-health/page.tsx",
  "src/app/(dashboard)/app/analytics/[siteId]/tracking-health/check/page.tsx",
  // One review's own page: it holds one review and no chart, so it carries no box (Anthony, 1 December 2026, of the
  // Reviews plan's question 4: "ok"; reviews-redo-plan-2026-12-01.md).
  "src/app/(dashboard)/app/sites/[siteId]/reviews/review/page.tsx",
  // Visibility's websites list: not one website's figures (the same decision).
  "src/app/(dashboard)/app/sites/page.tsx",
  // A fix the Insights team drafted: it only forwards an old link to Local now (insights-removal-2026-12-04.md).
  "src/app/(dashboard)/app/sites/[siteId]/drafts/[draftId]/page.tsx",
  // A keyword's and a page's countries: the record's own tab, under the record's box.
  "src/app/(dashboard)/app/search-console/[siteId]/keywords/keyword/countries/page.tsx",
  "src/app/(dashboard)/app/search-console/[siteId]/pages/page/countries/page.tsx",
  // A landing page's own screen retired (landing-pages-flow-plan.md LF8): it only forwards an old link to the page's own screen.
  "src/app/(dashboard)/app/analytics/[siteId]/landing-pages/page/page.tsx",
  // Landing pages is Funnel now: its old address only forwards there.
  "src/app/(dashboard)/app/analytics/[siteId]/landing-pages/page.tsx",
  // Events is part of Conversions now (ga-conversions-visitors-plan.md CV1): its old address only forwards there.
  "src/app/(dashboard)/app/analytics/[siteId]/events/page.tsx",
  // Mentions is in Generative Search now (generative-search-mentions-plan-2026-11-24.md, G5): its old address only forwards there.
  "src/app/(dashboard)/app/sites/[siteId]/ai/mentions/page.tsx",
  // So is Share of voice (generative-search-share-of-voice-plan-2026-11-24.md, S1): its old address only forwards there.
  "src/app/(dashboard)/app/sites/[siteId]/ai/share-of-voice/page.tsx",
  // So is Fan-out queries (generative-search-fan-out-plan-2026-11-24.md, F1): its old address only forwards there.
  "src/app/(dashboard)/app/sites/[siteId]/ai/searched/page.tsx",
  // AI demand is gone (Anthony, 24 November 2026: "take it out"): its old address only forwards to the Overview.
  "src/app/(dashboard)/app/sites/[siteId]/ai/demand/page.tsx",
  // Sources cited, Read but not cited and Businesses recommended are in Generative Search now
  // (generative-search-four-pages-plan-2026-11-25.md, F6), and Share of voice is part of its Businesses: each old
  // address only forwards there.
  "src/app/(dashboard)/app/sites/[siteId]/ai/sources/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/ai/read/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/ai/businesses/page.tsx",
  // Full answers came off on 30 November 2026 (full-answers-removal-plan-2026-11-25.md): its old address only forwards
  // to a question's page in Generative Search, or Mentions.
  "src/app/(dashboard)/app/sites/[siteId]/ai/answers/page.tsx",
  // So did Your assets and Your pages (your-assets-and-pages-removal-2026-11-30.md): their old addresses only forward,
  // to Overview and to Pages.
  "src/app/(dashboard)/app/sites/[siteId]/assets/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/your-pages/page.tsx",
  // So did Google results, all six pages (google-results-removal-2026-11-30.md): their old addresses only forward, to
  // Keywords, Fan-out queries, New and lost, Competitor overview (Organic competitors until 1 December 2026) and the
  // Overview.
  "src/app/(dashboard)/app/sites/[siteId]/google/searches/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/google/fan-out/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/google/moves/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/google/above/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/google/features/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/google/questions/page.tsx",
  // So did Paid search, both pages (paid-search-removal-2026-11-30.md): their old addresses only forward to the Overview.
  "src/app/(dashboard)/app/sites/[siteId]/paid/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/paid/keywords/page.tsx",
  // Backlinks was trimmed to Referring domains and Broken backlinks (backlinks-trim-2026-11-30.md): the other pages' old
  // addresses only forward to Referring domains.
  "src/app/(dashboard)/app/sites/[siteId]/backlinks/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/backlinks/compared/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/backlinks/quality/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/backlinks/where/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/backlinks/all/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/backlinks/anchors/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/backlinks/anchors/anchor/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/backlinks/ips/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/backlinks/new-lost/page.tsx",
  // So did Organic competitors and Suggested competitors (organic-suggested-removal-2026-12-01.md): their old addresses
  // only forward to Competitor overview.
  "src/app/(dashboard)/app/sites/[siteId]/competitors/organic/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/competitors/suggested/page.tsx",
  // So did Web mentions, all three pages (web-mentions-removal-2026-11-30.md): their old addresses only forward to the
  // Overview.
  "src/app/(dashboard)/app/sites/[siteId]/mentions/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/mentions/rivals/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/mentions/listed/page.tsx",
  "src/app/(dashboard)/app/generative-search/[siteId]/share-of-voice/page.tsx",
  // A website in Generative Search opens on Mentions: its own address only forwards there.
  "src/app/(dashboard)/app/generative-search/[siteId]/page.tsx",
  // Brand radar moved to Generative Search (brand-radar-generative-search-plan-2026-11-26.md): its five old addresses
  // only forward there.
  "src/app/(dashboard)/app/sites/[siteId]/radar/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/radar/sources/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/radar/sources/website/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/radar/gaps/page.tsx",
  "src/app/(dashboard)/app/sites/[siteId]/radar/question/page.tsx",
  // Visitors is Visits now (visits-redo-plan-2026-11-03.md): its old address only forwards there.
  "src/app/(dashboard)/app/analytics/[siteId]/visitors/page.tsx",
  // Citations: where a company adds its offices and the competitors it tracks, a setup page rather than one website's
  // figures (local-redo-plan-2026-12-01.md, L5; the same decision as the connection pages).
  "src/app/(dashboard)/app/sites/[siteId]/local/listings/page.tsx",
  // Rival activity is part of Local competitors now (the same plan): its old address only forwards there.
  "src/app/(dashboard)/app/sites/[siteId]/local/activity/page.tsx",
]);

const screens = () => ROOTS.flatMap((root) => walkFiles(path.join(repoRoot, root), new Set([".tsx"])))
  .map(relativePath)
  .filter((file) => file.endsWith("/page.tsx") && !FORMS.has(file));

// A record's screen draws its box itself (`SearchConsoleRecordScreen`, `BingRecordScreen`).
const carriesBox = (file: string) => /<(SiteSees|HakkenSees|ResearchSees|SearchConsoleSees|AnalyticsSees|SearchConsoleRecordScreen|BingSees|BingRecordScreen)\b/.test(readRepoFile(file));

describe("What Hakken sees on every Visibility screen", () => {
  test("every screen opens with the box", () => {
    const missing = screens().filter((file) => !carriesBox(file));
    expect(missing, "A Visibility screen without What Hakken sees. Render <SiteSees> under its title (docs/plans/active/discovery-detail-and-hakken-sees-plan.md §6).").toEqual([]);
  });

  test("every box names a screen whose words exist in English and Italian", () => {
    const unworded = screens().flatMap((file) => [...readRepoFile(file).matchAll(/<(SiteSees|ResearchSees|SearchConsoleSees|AnalyticsSees)\s+screen="([^"]+)"/g)].flatMap(([, box, screen]) =>
      [en, it].flatMap((messages) => {
        const words = (box === "SiteSees" ? messages.sites.seen
          : box === "SearchConsoleSees" ? messages.searchConsole.seen
            : box === "AnalyticsSees" ? messages.googleAnalytics.seen
              : messages.keywordResearch.seen) as Record<string, unknown>;
        return words[screen] ? [] : [`${file}: ${box} "${screen}"`];
      })));
    expect(unworded, "A box's screen has no words: add them under sites.seen (or keywordResearch.seen) in both languages.").toEqual([]);
  });
});
