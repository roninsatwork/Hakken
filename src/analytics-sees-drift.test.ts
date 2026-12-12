import path from "path";
import { existsSync } from "fs";
import { describe, expect, test } from "vitest";
import en from "@/messages/en.json";
import it from "@/messages/it.json";
import { readRepoFile, relativePath, repoRoot, walkFiles } from "./test/driftUtils";

/**
 * Every Google Analytics screen with figures opens with What Hakken sees
 * (docs/plans/active/google-analytics-plan.md §14; Anthony, 2026-10-10: "Its
 * the system acting as an SEO agent and SEO expert giving advice on the
 * screen … could add them across each of the analytics screens"), the
 * sibling of Visibility's guard (`hakken-sees-drift.test.ts`).
 *
 * The list is explicit, screen by screen as §15 numbers them. The states a
 * screen passes through carry their box in the same file: Not connected yet
 * (12, in `AnalyticsConnectCard`), Nothing counted yet (16) on Conversions, a device asked of Google (17) on
 * Landing pages, Needs reconnecting (18) on Overview. Three have nothing to
 * read and carry none: Choose the property (13), The first 90 days coming in
 * (15) and the bell (19). Heroes and attention (3) was removed on
 * 2026-10-13 (Anthony: "remove the page please we don't need it"), and a
 * landing page's own screen (7) on 2026-10-14: every page opens the page's
 * own screen (landing-pages-flow-plan.md LF8). Connection (11) and Choose
 * what counts (14) lost theirs on 2026-10-31: connection pages carry no box
 * (Anthony; sees-every-page-plan-2026-10-31.md). Your websites (1) lost its
 * box on 2026-11-04 (`NO_BOX`). Tracking health (10) and a check's own screen
 * lost theirs the same day and have their eye again since 2026-12-12: the fixed
 * "How it gets fixed" line came off, and the eye says what to do when pressed
 * (advice-in-ask-hakken-2026-12-12.md).
 */
const ANALYTICS = "src/app/(dashboard)/app/analytics";

const ANALYTICS_SCREENS = [
  `${ANALYTICS}/[siteId]/page.tsx`, // 2 · Overview, and 18 · Needs reconnecting
  `${ANALYTICS}/[siteId]/channels/page.tsx`, // 4 · Channels
  `${ANALYTICS}/[siteId]/channels/channel/page.tsx`, // 5 · A channel's own screen
  `${ANALYTICS}/[siteId]/funnel/page.tsx`, // 6 · Funnel (was Landing pages), and 17 · a device asked of Google
  `${ANALYTICS}/[siteId]/all-pages/page.tsx`, // 8 · All pages
  `${ANALYTICS}/[siteId]/all-pages/page/page.tsx`, // 21 · A page's own screen (second round, §18.2)
  `${ANALYTICS}/[siteId]/events/event/page.tsx`, // 23 · An event's own screen
  `${ANALYTICS}/[siteId]/campaigns/page.tsx`, // 17 · Campaigns
  `${ANALYTICS}/[siteId]/visits/page.tsx`, // 15 · Visits (was Visitors: its old address forwards there)
  `${ANALYTICS}/[siteId]/products/page.tsx`, // 25 · Products
  `${ANALYTICS}/[siteId]/services/page.tsx`, // Services, a service business's own Products (services-new-page-plan-2026-11-07.md)
  `${ANALYTICS}/[siteId]/live/page.tsx`, // 14 · Live
  // 22 · Events is part of Conversions (ga-conversions-visitors-plan.md CV1): its old address forwards there.
  `${ANALYTICS}/[siteId]/conversions/page.tsx`, // 9 · Conversions, with every event, and 16 · Nothing counted yet
  `${ANALYTICS}/[siteId]/tracking-health/page.tsx`, // 10 · Tracking health
  `${ANALYTICS}/[siteId]/tracking-health/check/page.tsx`, // A tracking health check's own screen
  `${ANALYTICS}/_components/AnalyticsNotices.tsx`, // 12 · Not connected yet, on every page until connected
];

/**
 * Screens that show no one website's own figures, and so carry no box (Anthony, 2026-11-03: "We dont need the eye on
 * non website data related pages", then "Agree"): the websites list.
 */
const NO_BOX = [
  `${ANALYTICS}/page.tsx`, // 1 · Your websites
];

const seenWords = (messages: typeof en) => (messages.googleAnalytics as unknown as { seen?: Record<string, unknown> }).seen ?? {};

describe("What Hakken sees on every Google Analytics screen", () => {
  test("every screen listed is there, and opens with the box", () => {
    const missing = ANALYTICS_SCREENS.filter((file) => !existsSync(path.join(repoRoot, file)));
    expect(missing, "A listed Analytics screen has moved: list it where it is now.").toEqual([]);
    const boxless = ANALYTICS_SCREENS.filter((file) => !/<AnalyticsSees\b/.test(readRepoFile(file)));
    expect(boxless, "An Analytics screen without What Hakken sees. Render <AnalyticsSees> under its title (google-analytics-plan.md §14).").toEqual([]);
  });

  test("a screen with no one website's figures carries no box", () => {
    const boxed = NO_BOX.filter((file) => /<AnalyticsSees\b/.test(readRepoFile(file)));
    expect(boxed, "Take its box off: it shows no one website's figures.").toEqual([]);
  });

  test("every box names a screen whose words exist in English and Italian, with its links", () => {
    const files = walkFiles(path.join(repoRoot, ANALYTICS), new Set([".tsx"])).map(relativePath).filter((file) => !file.includes(".test."));
    const named = files.flatMap((file) => [...readRepoFile(file).matchAll(/<AnalyticsSees screen="([^"]+)"/g)].map(([, screen]) => ({ file, screen })));
    expect(named.length).toBeGreaterThanOrEqual(ANALYTICS_SCREENS.length);
    const unworded = named.flatMap(({ file, screen }) => [en, it].flatMap((messages) => (seenWords(messages)[screen] ? [] : [`${file}: AnalyticsSees "${screen}"`])));
    expect(unworded, "A box's screen has no words: add them under googleAnalytics.seen in both languages.").toEqual([]);
    for (const messages of [en, it]) expect(seenWords(messages).links, "googleAnalytics.seen.links").toBeTypeOf("object");
  });
});
