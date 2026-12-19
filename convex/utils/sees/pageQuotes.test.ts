import { describe, expect, test } from "vitest";
import type { Fact } from "../insightFacts";
import { seesFrom } from "../seesAsk";
import { quoteFault, quoteFinder, quotesIn } from "./pageQuotes";

/** What the eye calls out of date must be on the page (sitemap-and-freshness-plan-2026-12-18.md, step 9). */
const PAGES = [{ page: "/app-developers-london/", text: "# App developers in London\n\nOur **[2023 prices](https://shop.example/prices)** start at £15,000.\nWe’re one of London’s newest studios." }];
const onPage = quoteFinder(PAGES);

describe("words quoted from a page", () => {
  test("are found as a reader sees them, past its links, bold and curly quotes, and nothing else is", () => {
    expect(quotesIn("Change “2023 prices” and \"newest studios.\" on the page.")).toEqual(["2023 prices", "newest studios."]);
    for (const quote of ["2023 prices start at £15,000.", "We're one of London's newest", "our 2023 prices…"]) expect(onPage(quote), quote).toBe(true);
    for (const quote of ["2022 prices", "start at £12,000", "…"]) expect(onPage(quote), quote).toBe(false);
  });

  test("a quote that isn't there goes back, and so do words called old and never quoted", () => {
    expect(quoteFault("Change “2021 prices” on /app-developers-london/.", onPage)).toMatch(/aren't on the pages read/);
    expect(quoteFault("/app-developers-london/ is out of date.", onPage)).toMatch(/didn't quote/);
    expect(quoteFault("Change “2023 prices” on /app-developers-london/, as they're out of date.", onPage)).toBeNull();
    expect(quoteFault("Change the 2023 prices on /app-developers-london/.", onPage)).toMatch(/named a year/);
    expect(quoteFault("Nobody has changed /app-developers-london/ since 1 November 2025.", onPage)).toBeNull();
    expect(quoteFault("Look at /app-developers-london/ first.", onPage)).toBeNull();
  });

  test("the Editor lets a quote keep its own numbers, and still sends back one the writer typed", () => {
    const facts = new Map<string, Fact>([["a", { key: "a", value: 91, unit: "count", source: "searchConsole", label: "pages over a year old" }]]);
    const links = [{ label: "Open /app-developers-london/", href: "/app/x" }];
    const answer = (words: string) => ({ says: ["[[a]] of your pages haven't changed in a year."], steps: [{ words, link: 0 }] });
    const good = "Change “2023 prices start at £15,000” on /app-developers-london/ to today's.";
    expect(seesFrom(answer(good), facts, links, { pagesRead: PAGES })).toMatchObject({ ok: true, steps: [{ words: good }] });
    expect(seesFrom(answer("Change “2021 prices” on /app-developers-london/."), facts, links, { pagesRead: PAGES })).toMatchObject({ ok: false });
    expect(seesFrom(answer("Change the £15,000 price on /app-developers-london/."), facts, links, { pagesRead: PAGES })).toMatchObject({ ok: false });
    // After the rewrite a step quoting what isn't there is left off and the rest stands.
    expect(seesFrom(answer("Change “2021 prices” on /app-developers-london/."), facts, links, { pagesRead: PAGES, salvage: true })).toMatchObject({ ok: true, steps: [] });
    // On any other page a quote is judged as it always was.
    expect(seesFrom(answer("Change “£15,000” on the page."), facts, links)).toMatchObject({ ok: false });
  });
});
