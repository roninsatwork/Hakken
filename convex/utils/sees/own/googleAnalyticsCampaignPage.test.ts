import { describe, expect, test } from "vitest";
import { expectEyeHolds } from "@/src/test/eyeHolds";
import { readFixture } from "@/src/test/readFixture";
import { campaignPageEyeData, type CampaignPage } from "../eyeData/googleAnalyticsCampaignPage";
import { findingWords } from "../findings";
import { pageDataFor } from "../pageData";
import { pageFindings } from "../pageFindings";

/** One campaign's own page, on a shop's biggest campaign as saved on 18 December 2026, on every period the Dates menu offers. */
const SAVED = readFixture("moreHandlesCampaignPage") as unknown as Record<string, NonNullable<CampaignPage>>;
const SCREEN = "googleAnalytics.campaign";
const WORDS = { name: "Zombies", place: "Google Ads", names: { left: "Left straight away", bought: "Bought", conversions: "Conversions", allCampaigns: "All campaign visits" }, thing: (event: string) => event.replace(/_/g, " ") };
const eye = (page: CampaignPage | undefined, sells = true) => campaignPageEyeData(page, sells, WORDS);
const said = (page: CampaignPage, sells = true) => pageFindings(SCREEN, pageDataFor(eye(page, sells), SCREEN)).map(findingWords);

describe("one campaign's own page finds at least four things on every period the date menu offers", () => {
  test.each(Object.keys(SAVED))("%s", (period) => {
    const page = SAVED[period];
    expectEyeHolds(SCREEN, pageDataFor(eye(page), SCREEN) as never);
    const words = said(page);
    expect(words.length, words.join("\n")).toBeGreaterThanOrEqual(4);
    // Its visits lead, against the dates before, or as its share of all campaign visits where there's nothing before.
    expect(words[0], words.join("\n")).toMatch(/^Zombies: (visits (up|down)|[\d,]+ of All campaign visits)/);
  });
});

describe("what it says, and what it won't", () => {
  test("November: the fall beside what was bought, its share, those who left at once, and what most visits did", () => {
    const words = said(SAVED.lastMonth).join("\n");
    expect(words).toContain("Zombies: visits down 50.9%, to 2013 from 4097 the span before; Bought: down 46.3%.");
    expect(words).toContain("of All campaign visits");
    expect(words).toMatch(/Left straight away: \d+ of Zombies's visits/);
    expect(words).toMatch(/add to cart: \d+ of Zombies's visits/);
  });

  test("a website that sells nothing speaks of its events, never of what was bought", () => {
    const words = said(SAVED.lastMonth, false).join("\n");
    expect(words).toContain("Conversions: down 50.1%");
    expect(words).not.toContain("Bought");
  });

  test("undefined while it's read, null for a campaign that isn't there, and nothing made up for one with no visits", () => {
    expect(eye(undefined)).toBeUndefined();
    expect(eye({ ...SAVED.lastMonth, preparing: true })).toBeUndefined();
    expect(eye(null)).toBeNull();
    expect(said({ ...SAVED.lastMonth, figures: null, did: [] })).toEqual([]);
  });

  test("a few visits make no shares of them", () => {
    const few = (now: number, before: number) => ({ now, before });
    const words = said({ ...SAVED.lastMonth, figures: { visits: few(3, 2), engaged: few(1, 1), bought: few(0, 0), conversions: few(1, 0) }, did: [{ event: "add_to_cart", times: 1, timesBefore: 0, visits: 1 }] } as CampaignPage);
    expect(words.join("\n")).not.toContain("Zombies's visits");
  });
});
