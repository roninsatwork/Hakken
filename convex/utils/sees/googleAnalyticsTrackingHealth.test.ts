import { describe, expect, test } from "vitest";
import en from "@/messages/en.json";
import { expectEyeHolds } from "@/src/test/eyeHolds";
import { readFixture } from "@/src/test/readFixture";
import { healthResult, trackingCheckEyeData, trackingHealthEyeData, type HealthCheckForEye, type HealthForEye } from "./eyeData/googleAnalyticsTrackingHealth";
import { findingWords, type Finding } from "./findings";
import { pageDataFor } from "./pageData";
import { pageFindings } from "./pageFindings";

/**
 * Tracking health's eye and a check's own page's (advice-in-ask-hakken-2026-12-12.md): the fixed "How it gets fixed" line
 * came off the check's page, so the eye is what says what to do, from the page's own figures. The page has no date menu:
 * its checks run once a week, so it's held to three websites written by hand in the shape the weekly run keeps
 * (`trackingHealthByHand.json`): one with a lot not right, one all good, and one whose tracking stopped. Each page's
 * figures are built as the page builds them (`trackingHealthEyeData`, `trackingCheckEyeData`), cut as the eye cuts them
 * (`pageDataFor`), then read by its rules, and its eye is held to its promises (`expectEyeHolds`).
 */

type Website = HealthForEye & { found: Record<string, string> };
const { websites }: { websites: Record<"bitOut" | "allGood" | "stopped", Website> } = readFixture("trackingHealthByHand");
const CHECKS = en.googleAnalytics.health.checks as Record<string, { name: string; passing: string; why: string; affects: string }>;
const RESULTS = en.googleAnalytics.health.results;
const HEALTH = "googleAnalytics.trackingHealth";
const CHECK = "googleAnalytics.trackingHealthCheck";

/** A check in the page's words, as `useHealthWords` gives them: what each check that isn't all good found is the fixture's. */
const wordsOn = (website: Website) => (check: HealthCheckForEye) => ({
  name: CHECKS[check.check].name,
  result: RESULTS[healthResult(check)],
  found: check.passing ? CHECKS[check.check].passing : website.found[check.check] ?? "",
  why: CHECKS[check.check].why,
  affects: CHECKS[check.check].affects,
});
const eventName = (name: string) => (en.googleAnalytics.events as Record<string, string>)[name] ?? name;
const checkOf = (website: Website, code: string) => website.checks.find((check) => check.check === code)!;
const checkPage = (website: Website, code: string) => trackingCheckEyeData(website, checkOf(website, code), wordsOn(website)(checkOf(website, code)), eventName);

function said(screen: string, data: unknown): { findings: Finding[]; words: string[] } {
  expectEyeHolds(screen, data);
  const findings = pageFindings(screen, pageDataFor(data, screen));
  const words = findings.map(findingWords);
  // Never money: no check's value is handed, and no finding speaks of it.
  expect(/£|\$|€|revenue|worth|value|money|spend/i.test(words.join("\n")), words.join("\n")).toBe(false);
  return { findings, words };
}

describe("Tracking health's eye finds what each check found, those not right first", () => {
  test("a website with a lot not right: the checks that put figures out first, each beside its whole, then the one with no effect", () => {
    const data = trackingHealthEyeData(websites.bitOut, wordsOn(websites.bitOut));
    const { findings, words } = said(HEALTH, data);
    const names = findings.map((one) => one.params.name);
    // The table's order: a conversion counting the wrong thing is the costliest of those the figures can say.
    expect(names[0], words.join("\n")).toBe(CHECKS.SOMETHING_ELSE.name);
    expect(findings[0].params).toMatchObject({ value: 1, outOf: 5 });
    expect(findings.find((one) => one.params.name === CHECKS.NEVER_HAPPENS.name)?.params, words.join("\n")).toMatchObject({ value: 2, outOf: 5 });
    // The page's "88 in 100" box: the visits whose channel and first page Google knows, out of the last 30 days'.
    expect(findings.find((one) => one.params.name === CHECKS.TOO_MUCH_UNKNOWN.name)?.params, words.join("\n")).toMatchObject({ value: 1232, outOf: 1400, measure: "visits" });
    expect(findings.find((one) => one.params.name === CHECKS.CONVERSIONS_ELSEWHERE.name)?.params, words.join("\n")).toMatchObject({ value: 24, outOf: 46, measure: "events" });
    // Visits from other websites change no figure the reader sees: said, but last.
    expect(names.at(-1), words.join("\n")).toBe(CHECKS.STRANGERS.name);
    expect(findings.at(-1)?.params, words.join("\n")).toMatchObject({ value: 295, outOf: 1675 });
    expect(findings.length).toBeGreaterThanOrEqual(4);
  });

  test("every check reaches the writer, in the table's order, with the figures behind what it found", () => {
    const data = trackingHealthEyeData(websites.bitOut, wordsOn(websites.bitOut))!;
    const rows = data.checks as Array<Record<string, unknown>>;
    expect(rows).toHaveLength(15);
    expect(data).toMatchObject({ checksRun: 15, checksNotRight: 7, eventsCounted: 5 });
    expect(rows.slice(0, 7).every((row) => row.figuresOut === true)).toBe(true);
    expect(rows.find((row) => row.name === CHECKS.SUDDEN_FALL.name)).toMatchObject({ fellPercent: 46, result: RESULTS.off });
    expect(rows.find((row) => row.name === CHECKS.ENQUIRY_UNCOUNTED.name)).toMatchObject({ timesIn12Months: 179 });
    // A conversion's value is money: its check says what it found, and hands no figure.
    const noValue = rows.find((row) => row.name === CHECKS.NO_VALUE.name)!;
    expect(Object.values(noValue).filter((value) => typeof value === "number")).toEqual([]);
  });

  test("a website with every check good: no check said as a problem, and the visits Google knows", () => {
    const { findings, words } = said(HEALTH, trackingHealthEyeData(websites.allGood, wordsOn(websites.allGood)));
    expect(findings.map((one) => one.params.name), words.join("\n")).toEqual([CHECKS.TOO_MUCH_UNKNOWN.name]);
    expect(findings[0].params).toMatchObject({ value: 1188, outOf: 1200 });
  });

  test("a website whose tracking stopped: the day and the drop lead what the writer reads", () => {
    const data = trackingHealthEyeData(websites.stopped, wordsOn(websites.stopped))!;
    said(HEALTH, data);
    const rows = data.checks as Array<Record<string, unknown>>;
    expect(rows[0]).toMatchObject({ name: CHECKS.TRACKING_STOPPED.name, noVisitsOn: "2026-12-09", figuresOut: true });
    expect(rows[1]).toMatchObject({ name: CHECKS.SUDDEN_FALL.name, fellPercent: 52, figuresOut: true });
  });

  test("no checks yet: nothing for the eye, which the layout's stands in for", () => {
    expect(trackingHealthEyeData(null, wordsOn(websites.bitOut))).toBeUndefined();
    expect(trackingHealthEyeData({ ...websites.bitOut, checks: [] }, wordsOn(websites.bitOut))).toBeUndefined();
  });
});

describe("a check's own page's eye: what it found, why it matters, and what it names", () => {
  test("every check of every website builds, and its eye holds", () => {
    for (const website of Object.values(websites)) {
      for (const check of website.checks) said(CHECK, checkPage(website, check.check));
    }
  });

  test("events that never happen: so many of the events counted, with each one named and its times", () => {
    const data = checkPage(websites.bitOut, "NEVER_HAPPENS");
    const { findings, words } = said(CHECK, data);
    expect(findings[0]?.params, words.join("\n")).toMatchObject({ name: CHECKS.NEVER_HAPPENS.name, value: 2, outOf: 5 });
    expect(data).toMatchObject({ why: CHECKS.NEVER_HAPPENS.why, namedEvents: [{ inGoogleAnalytics: "live_chat_event", timesLast30Days: 0 }, { inGoogleAnalytics: "phone_number_click", timesLast30Days: 0 }] });
  });

  test("visits from other websites: the busiest addresses, each against every address's visits", () => {
    const data = checkPage(websites.bitOut, "STRANGERS");
    const { findings, words } = said(CHECK, data);
    expect(findings.map((one) => one.params.name), words.join("\n")).toEqual([CHECKS.STRANGERS.name, "shop.acme-shop.test", "staging.acme-shop.test"]);
    expect(findings[1].params).toMatchObject({ value: 220, outOf: 1675 });
    expect((data.namedAddresses as unknown[])[0]).toEqual({ name: "shop.acme-shop.test", visitsLast30Days: 220 });
  });

  test("an address of its own whose events aren't counted, and the pages counted too often", () => {
    expect(said(CHECK, checkPage(websites.bitOut, "CONVERSIONS_ELSEWHERE")).findings[0]?.params).toMatchObject({ value: 24, outOf: 46 });
    expect(checkPage(websites.bitOut, "COUNTED_AGAIN")).toMatchObject({ pages: 2, namedPages: [{ name: "/services/" }, { name: "/about/" }] });
  });

  test("a check that's all good names nothing", () => {
    const data = checkPage(websites.allGood, "NEVER_HAPPENS");
    expect(data).toMatchObject({ passing: true, figuresOut: false, result: RESULTS.good });
    expect(data.namedEvents).toBeUndefined();
    expect(said(CHECK, data).findings).toEqual([]);
  });
});
