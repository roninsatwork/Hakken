import { describe, expect, test } from "vitest";
import type { Fact } from "./insightFacts";
import { CAUSE_TALK, MOVED, datesBeforeFor, figuresForJudge, sentenceSlip, withoutBareContrast, withoutLeadIn, beforeNamed, factsOf, fromSeesKey, namesWithNumbersIn, seesFrom, seesKey, seesPath, partMonthSaid, spoken, writerFor, withoutNames, withoutTypedUnits, firstAnswerStands } from "./seesAsk";
import { factsByKey } from "./insightFacts";

/**
 * The eye asks the Insights team (sees-conversion-specialist-plan-2026-10-30.md):
 * one answer per website, page, dates, country and device; the Editor's code
 * checks on what the specialist wrote — every number one the page handed
 * over, none typed, short plain sentences, a step's link one of the page's.
 */
const ask = {
  screen: "googleAnalytics.conversions",
  period: "lastMonth",
  country: "gbr",
  device: "",
  facts: [
    { key: "conv.total.now", value: 28623, unit: "count" as const, label: "conversions last month" },
    { key: "conv.total.before", value: 31880, unit: "count" as const, label: "conversions the month before" },
    { key: "conv.purchases.now", value: 1258, unit: "count" as const, label: "purchases last month" },
    { key: "conv.worth.now", value: 104165, unit: "money" as const, label: "worth of the purchases", currency: "GBP" },
    { key: "conv.rate.now", value: 3.5, unit: "percent" as const, label: "purchases in every hundred visits" },
  ],
};
const links = [{ label: "Tracking health", href: "/app/analytics/s1/tracking-health" }, { label: "Funnel", href: "/app/analytics/s1/funnel" }];

describe("the eye's ask", () => {
  test("one key per website, page, dates, country and device: change any and it is a new answer (S9)", () => {
    const key = seesKey(ask);
    expect(key).toBe("googleAnalytics.conversions|lastMonth|||gbr|");
    expect(seesKey({ ...ask, device: "mobile" })).not.toBe(key);
    expect(seesKey({ ...ask, country: "irl" })).not.toBe(key);
    expect(seesKey({ ...ask, period: "custom", from: "2026-10-01", to: "2026-10-14" })).not.toBe(key);
  });

  test("a screen about one record keeps one answer per record: each page's own screen its own (page-screen-redo-plan-2026-11-03.md)", () => {
    const page = { screen: "googleAnalytics.page", period: "lastMonth", country: "", device: "" };
    const pageA = seesKey({ ...page, path: "/app/analytics/s1/all-pages/page?key=~fu&period=lastMonth&from=all-pages" });
    expect(pageA).toBe("googleAnalytics.page?key=~fu|lastMonth||||");
    expect(seesKey({ ...page, path: "/app/analytics/s1/all-pages/page?key=~1u" })).not.toBe(pageA);
    // Filters and views are no record: the same page under another filter is the same answer, its figures checked.
    expect(seesKey({ ...page, path: "/app/analytics/s1/all-pages/page?key=%7Efu&device=mobile&chartShow=less" })).toBe(pageA);
    // A screen about no one record is keyed as before.
    expect(seesKey({ ...page, path: "/app/analytics/s1/products?chartShow=less" })).toBe("googleAnalytics.page|lastMonth||||");
    expect(fromSeesKey(pageA)).toEqual({ screen: "googleAnalytics.page", record: "key=~fu", period: "lastMonth", country: "", device: "" });
    expect(fromSeesKey("googleAnalytics.conversions|custom|2026-10-01|2026-10-14|gbr|mobile")).toEqual({ screen: "googleAnalytics.conversions", period: "custom", from: "2026-10-01", to: "2026-10-14", country: "gbr", device: "mobile" });
    // The address the chat is told: the path and its record, never its filters.
    expect(seesPath("/app/analytics/s1/conversions/pages", "?event=purchase&by=channel&key=Organic%20Search&period=lastWeek")).toBe("/app/analytics/s1/conversions/pages?key=Organic%20Search&event=purchase&by=channel");
    expect(seesPath("/app/analytics/s1/all-pages/page", "?key=~fu")).toBe("/app/analytics/s1/all-pages/page?key=~fu");
    expect(seesPath("/app/analytics/s1/products", "")).toBe("/app/analytics/s1/products");
  });

  test("the page's figures become the team's facts, Analytics' and the home country's", () => {
    const facts = factsOf({ ...ask, from: "2026-09-01", to: "2026-09-30" });
    expect(facts[0]).toEqual({ key: "conv.total.now", value: 28623, unit: "count", source: "analytics", label: "conversions last month", from: "2026-09-01", to: "2026-09-30", country: "gbr" });
    expect(facts[3].currency).toBe("GBP");
  });

  test("the Editor passes sentences that name the page's figures, filled in, and steps with the page's links", () => {
    const verdict = seesFrom({
      says: ["[[conv.purchases.now]] purchases last month, worth [[conv.worth.now]].", "Conversions fell to [[conv.total.now]] from [[conv.total.before]]."],
      steps: [{ words: "Find why [[conv.total.now]] conversions hold so few purchases.", link: 0 }],
    }, factsByKey(factsOf(ask)), links);
    expect(verdict).toEqual({
      ok: true,
      says: ["1,258 purchases last month, worth £104,165.", "Conversions fell to 28,623 from 31,880."],
      steps: [{ words: "Find why 28,623 conversions hold so few purchases.", link: "Tracking health", href: "/app/analytics/s1/tracking-health" }],
    });
  });

  test("every fault is named at once for the rewrite; after it a sentence with a fault is left off, never the whole bubble (Anthony, 2026-11-03: \"this is really poor from the ai\")", () => {
    const facts = factsByKey(factsOf(ask));
    const long = "Even though people browse a great deal deeper when they stay, [[conv.total.now]] conversions came, against [[conv.total.before]] for the month before that one.";
    const answer = { says: ["Conversions fell to [[conv.total.now]] from [[conv.total.before]].", "[[conv.baskets.left]] baskets were left.", long], steps: [{ words: "Check checkout on phones.", link: 0 }, { words: "Grow sales.", link: 7 }] };
    // The first check names all three faults, so the one rewrite can mend them all.
    const first = seesFrom(answer, facts, links);
    expect(first.ok).toBe(false);
    if (!first.ok) for (const fault of ["neither on the page nor read", "ran past 20 words", "link was not one of the page's"]) expect(first.why).toContain(fault);
    // After the rewrite the sound sentence and step stand; the run's log is told what was left off.
    const kept = seesFrom(answer, facts, links, { salvage: true });
    expect(kept).toMatchObject({ ok: true, says: ["Conversions fell to 28,623 from 31,880."], steps: [{ words: "Check checkout on phones.", link: "Tracking health" }] });
    expect(kept.ok && kept.left).toHaveLength(3);
    // A first sentence with no figure is left off and the next one leads; nothing sound at all still goes back.
    expect(seesFrom({ says: ["Nothing much happened here.", "Conversions fell to [[conv.total.now]]."], steps: [] }, facts, links, { salvage: true })).toMatchObject({ ok: true, says: ["Conversions fell to 28,623."] });
    expect(seesFrom({ says: ["3 in 4 baskets were left."], steps: [] }, facts, links, { salvage: true })).toMatchObject({ ok: false, why: expect.stringContaining("Every sentence had a fault") });
  });

  test("past the bubble's figures, a sentence carrying a finding not yet said still stands (Overview, 2026-11-06)", () => {
    const many: Fact[] = Array.from({ length: 12 }, (_, at) => ({ key: `n.${at}`, value: at + 1, unit: "count" as const, source: "analytics" as const, label: `figure ${at}` }));
    const facts = factsByKey(many);
    const says = ["A went to [[n.0]] from [[n.1]].", "B went to [[n.2]] from [[n.3]].", "C went to [[n.4]] from [[n.5]].", "D went to [[n.6]] from [[n.7]].", "E went to [[n.8]] from [[n.9]].", "F went to [[n.10]] from [[n.11]]."];
    const kept = seesFrom({ says, steps: [] }, facts, links, { salvage: true, mustCover: [{ keys: ["n.8"], words: "E moved." }] });
    expect(kept).toMatchObject({ ok: true });
    if (kept.ok) {
      expect(kept.says).toContain("E went to 9 from 10.");
      // Anything else past the eight is still left off.
      expect(kept.says).not.toContain("F went to 11 from 12.");
    }
  });

  test("a sentence never names a part of the page: a leading one is cut off, any other goes back (the Visits eye, 2026-11-03)", () => {
    const facts = factsByKey(factsOf(ask));
    expect(seesFrom({ says: ["In the table, [[conv.total.now]] conversions came last month."], steps: [] }, facts, links)).toMatchObject({ ok: true, says: ["28,623 conversions came last month."] });
    expect(seesFrom({ says: ["Conversions fell to [[conv.total.now]], as the chart shows clearly."], steps: [] }, facts, links)).toMatchObject({ ok: false, why: expect.stringContaining("named a part of the page") });
    // A place on Google Maps is a figure of its own, never a part of the page.
    expect(seesFrom({ says: ["Your place on the map fell, with [[conv.total.now]] conversions."], steps: [] }, facts, links)).toMatchObject({ ok: true });
    expect(seesFrom({ says: ["Conversions on the chart fell to [[conv.total.now]]."], steps: [] }, facts, links)).toMatchObject({ ok: false, why: expect.stringContaining("named a part of the page") });
  });

  test("a sentence starts with a capital, but a name that starts small keeps its spelling (the Visits eye, 2026-11-04: \"IOS led\")", () => {
    const facts = factsByKey(factsOf(ask));
    expect(seesFrom({ says: ["iOS led with [[conv.total.now]] conversions."], steps: [] }, facts, links)).toMatchObject({ ok: true, says: ["iOS led with 28,623 conversions."] });
    expect(seesFrom({ says: ["conversions came to [[conv.total.now]]."], steps: [] }, facts, links)).toMatchObject({ ok: true, says: ["Conversions came to 28,623."] });
  });

  test("the Editor sends back a typed number, a figure neither on the page nor read, a long sentence, a stray link (S5, S7)", () => {
    const facts = factsByKey(factsOf(ask));
    expect(seesFrom({ says: ["3 in 4 baskets were left without buying."], steps: [] }, facts, links)).toMatchObject({ ok: false, why: expect.stringContaining("typed a number") });
    expect(seesFrom({ says: ["[[conv.baskets.left]] baskets were left."], steps: [] }, facts, links)).toMatchObject({ ok: false, why: expect.stringContaining("neither on the page nor read") });
    expect(seesFrom({ says: ["[[conv.total.now]] conversions, which is a great many more words than any client should ever be asked to read in one sentence of a bubble that opens for two seconds."], steps: [] }, facts, links)).toMatchObject({ ok: false, why: expect.stringContaining("20 words") });
    expect(seesFrom({ says: ["[[conv.total.now]] conversions."], steps: [{ words: "Grow [[conv.total.now]] conversions.", link: 7 }] }, facts, links)).toMatchObject({ ok: false, why: expect.stringContaining("link") });
    // A step names the thing to fix in words; it need not carry a figure (2026-10-30: "to correct 28,623" read like a robot).
    expect(seesFrom({ says: ["[[conv.total.now]] conversions."], steps: [{ words: "Go through checkout on a phone and find where people stop.", link: 0 }] }, facts, links)).toMatchObject({ ok: true });
    expect(seesFrom({ says: ["Nothing much happened here."], steps: [] }, facts, links)).toMatchObject({ ok: false, why: expect.stringContaining("names no figure") });
    // A guess at a reason the figures don't hold goes back in code, not only by the writer's rules (fix 4, 21 November 2026:
    // Products' "likely from a trade order", Purchases' "shoppers likely hesitate over delivery costs").
    for (const guess of [
      "[[conv.total.now]] conversions came, likely from a trade order.",
      "[[conv.total.now]] conversions came, which suggests shoppers hesitate over delivery costs.",
      "[[conv.total.now]] conversions came, probably from the sale.",
      "[[conv.total.now]] conversions came, and this may be because of the weather.",
    ]) expect(seesFrom({ says: [guess], steps: [] }, facts, links)).toMatchObject({ ok: false, why: expect.stringContaining("guessed at a reason") });
    // Words that only sound alike stand.
    expect(seesFrom({ says: ["[[conv.total.now]] conversions came, more than the likes of Paid Search."], steps: [] }, facts, links)).toMatchObject({ ok: true });
    expect(seesFrom({ says: [] }, facts, links)).toMatchObject({ ok: false });
  });

  test("the screen list names each page's writer, every section by its own specialist (sees-every-page-plan)", () => {
    expect(writerFor("googleAnalytics.conversions", [])).toBe("INSIGHTS_CONVERSION");
    // Tracking health has no eye since 2026-11-04 (Anthony: "We dont need the eye on non website data related pages"):
    // Visits names its own writer instead of the section's.
    expect(writerFor("googleAnalytics.visitors", [])).toBe("INSIGHTS_BEHAVIOUR");
    expect(writerFor("searchConsole.keywords", [])).toBe("INSIGHTS_SEARCH");
    expect(writerFor("bing.crawling", [])).toBe("INSIGHTS_TECHNICAL");
    expect(writerFor("clarity.pages", [])).toBe("INSIGHTS_BEHAVIOUR");
    expect(writerFor("visibility.backlinksAnchors", [])).toBe("INSIGHTS_LINKS");
    expect(writerFor("visibility.localMaps", [])).toBe("INSIGHTS_LOCAL");
    expect(writerFor("visibility.aiShare", [])).toBe("INSIGHTS_AI_VISIBILITY");
    expect(writerFor("visibility.somethingNew", [])).toBe("INSIGHTS_SEARCH");
  });
});

describe("once the team has read the website's screens (A1)", () => {
  test("a bubble that only says the page's own figures goes back; one that names a figure read beyond them passes", () => {
    const read: Array<[string, Fact]> = [["r1.products.steps.basketsLeftPercent", { key: "r1.products.steps.basketsLeftPercent", value: 93.1, unit: "percent", source: "analytics", label: "baskets left" }]];
    const facts = new Map([...factsByKey(factsOf(ask)), ...read]);
    const pageKeys = new Set(factsOf(ask).map((fact) => fact.key));
    expect(seesFrom({ says: ["[[conv.purchases.now]] purchases last month."], steps: [] }, facts, links, { pageKeys })).toMatchObject({ ok: false, why: expect.stringContaining("only said the page's own figures") });
    expect(seesFrom({ says: ["[[conv.purchases.now]] purchases last month.", "[[r1.products.steps.basketsLeftPercent]] of baskets never became a purchase."], steps: [] }, facts, links, { pageKeys }))
      .toMatchObject({ ok: true, says: ["1,258 purchases last month.", "93.1% of baskets never became a purchase."] });
  });
});

describe("a bubble readable in one go (2026-10-30: \"a wall of numbers\")", () => {
  test("a sentence that leans on one left off goes too, so it never points at the wrong thing (Campaigns, 2026-11-05: \"Its purchases also jumped\" read as another campaign's)", () => {
    const facts = factsByKey(factsOf(ask));
    const crowded = "Purchases reached [[conv.purchases.now]], worth [[conv.worth.now]], at [[conv.rate.now]].";
    const answer = { says: ["Conversions fell to [[conv.total.now]].", crowded, "Its share rose to [[conv.rate.now]].", "Purchases reached [[conv.purchases.now]]."], steps: [] };
    expect(seesFrom(answer, facts, links)).toMatchObject({ ok: true, says: ["Conversions fell to 28,623.", "Purchases reached 1,258."] });
    // Each word that leans on the last, and a sentence that stands by itself is kept.
    for (const leaning of ["It rose to [[conv.rate.now]].", "They rose to [[conv.rate.now]].", "This rose to [[conv.rate.now]].", "Those rose to [[conv.rate.now]].", "Also, it rose to [[conv.rate.now]]."]) {
      expect(seesFrom({ says: ["Conversions fell to [[conv.total.now]].", crowded, leaning], steps: [] }, facts, links)).toMatchObject({ ok: true, says: ["Conversions fell to 28,623."] });
    }
    expect(seesFrom({ says: ["Conversions fell to [[conv.total.now]].", crowded, "Italy rose to [[conv.rate.now]]."], steps: [] }, facts, links)).toMatchObject({ says: ["Conversions fell to 28,623.", "Italy rose to 3.5%."] });
    // With the last one kept, it has something to lean on.
    expect(seesFrom({ says: ["Conversions fell to [[conv.total.now]].", "Its rate is [[conv.rate.now]]."], steps: [] }, facts, links)).toMatchObject({ says: ["Conversions fell to 28,623.", "Its rate is 3.5%."] });
  });

  test("a first sentence with more than two figures goes back, a later one is left off; past eight figures the rest is left off; words the page never says go back", () => {
    const facts = factsByKey(factsOf(ask));
    expect(seesFrom({ says: ["[[conv.total.now]], [[conv.total.before]] and [[conv.purchases.now]] all moved."], steps: [] }, facts, links)).toMatchObject({ ok: false, why: expect.stringContaining("more than 2 figures") });
    expect(seesFrom({ says: ["[[conv.total.now]] conversions.", "[[conv.total.now]], [[conv.total.before]] and [[conv.purchases.now]] all moved.", "[[conv.purchases.now]] purchases."], steps: [] }, facts, links)).toMatchObject({ ok: true, says: ["28,623 conversions.", "1,258 purchases."] });
    const five = Array.from({ length: 5 }, () => "[[conv.total.now]] conversions, against [[conv.total.before]].");
    expect(seesFrom({ says: five, steps: [] }, facts, links)).toMatchObject({ ok: true, says: expect.arrayContaining([]) });
    expect((seesFrom({ says: five, steps: [] }, facts, links) as { says: string[] }).says).toHaveLength(4);
    expect(seesFrom({ says: ["[[conv.total.now]] conversions came from fewer clicks."], steps: [] }, facts, links, { analytics: true })).toMatchObject({ ok: false, why: expect.stringContaining("\"clicks\", which the page never says") });
  });
});

describe("the findings code found (sees-findings plan, phase 3)", () => {
  test("after the rewrite, one figure over stands if it alone carries a finding, and the rest of a crowded sentence's rule holds", () => {
    const facts = factsByKey(factsOf(ask));
    const crowded = "They made [[conv.total.now]] and [[conv.purchases.now]], under [[conv.rate.now]].";
    const answer = { says: ["Conversions fell to [[conv.worth.now]].", crowded], steps: [] };
    const carrying = [{ keys: ["conv.purchases.now"], words: "Purchases fell" }];
    // It carries a finding not yet said: it stands.
    expect(seesFrom(answer, facts, links, { mustCover: carrying, salvage: true })).toMatchObject({ ok: true, says: [expect.any(String), expect.stringContaining("They made")] });
    // Before the rewrite it's still left off, and the finding goes back to the writer, to say in a sentence of its own.
    expect(seesFrom(answer, facts, links, { mustCover: carrying })).toMatchObject({ ok: false, why: expect.stringContaining("in a sentence of its own") });
    // A finding already said is no reason to keep it.
    const said = { says: ["Purchases fell to [[conv.purchases.now]].", crowded], steps: [] };
    expect(seesFrom(said, facts, links, { mustCover: carrying, salvage: true })).toMatchObject({ ok: true, says: [expect.stringContaining("Purchases fell")] });
    // No finding to carry: left off as ever. Nor two figures over, whatever it carries.
    expect(seesFrom(answer, facts, links, { salvage: true })).toMatchObject({ ok: true, says: [expect.stringContaining("Conversions fell")] });
    const fourFigures = { says: ["Conversions fell to [[conv.worth.now]].", "They made [[conv.total.now]] and [[conv.purchases.now]], under [[conv.rate.now]] and [[conv.worth.now]]."], steps: [] };
    expect(seesFrom(fourFigures, facts, links, { mustCover: carrying, salvage: true, coverIfItCan: true })).toMatchObject({ ok: true, says: [expect.stringContaining("Conversions fell")] });
  });

  test("words that go back name every crowded sentence too, so the rewrite knows why a finding went (Volatility, 2026-11-20)", () => {
    const facts = factsByKey(factsOf(ask));
    // The press's shape: a first sentence that stands, then the sentence carrying a finding, with three figures.
    const answer = { says: ["Conversions fell to [[conv.worth.now]].", "They made [[conv.total.now]] and [[conv.purchases.now]], under [[conv.rate.now]]."], steps: [] };
    const carrying = [{ keys: ["conv.purchases.now"], words: "Purchases fell" }];
    const sent = seesFrom(answer, facts, links, { mustCover: carrying });
    expect(sent.ok).toBe(false);
    const why = (sent as { why: string }).why;
    // Both faults, the crowded sentence first: told only "It left out a finding", the writer wrote it the same way again.
    expect(why).toContain("A sentence named more than 2 figures: \"They made");
    expect(why.indexOf("named more than 2 figures")).toBeLessThan(why.indexOf("It left out a finding"));
    // When nothing else sends the words back, a crowded later sentence is still left off quietly and the rest stand.
    expect(seesFrom(answer, facts, links)).toMatchObject({ ok: true, says: [expect.stringContaining("Conversions fell")] });
  });

  test("after the rewrite, a first sentence one figure over stands when it carries a finding not yet said (Volatility, 2026-11-20)", () => {
    const facts = factsByKey(factsOf(ask));
    const carrying = [{ keys: ["conv.purchases.now"], words: "Purchases fell" }];
    const first = { says: ["They made [[conv.total.now]] and [[conv.purchases.now]], under [[conv.rate.now]].", "Conversions fell to [[conv.worth.now]]."], steps: [] };
    expect(seesFrom(first, facts, links, { mustCover: carrying, salvage: true })).toMatchObject({ ok: true, says: [expect.stringContaining("They made"), expect.stringContaining("Conversions fell")] });
    // Before the rewrite it still goes back, and with nothing to carry it is left off after it.
    expect(seesFrom(first, facts, links, { mustCover: carrying })).toMatchObject({ ok: false, why: expect.stringContaining("more than 2 figures") });
    expect(seesFrom(first, facts, links, { salvage: true })).toMatchObject({ ok: true, says: [expect.stringContaining("Conversions fell")] });
  });

  test("a sentence saying one figure caused another goes back, and after the rewrite is left off (Volatility, 2026-11-20)", () => {
    // The two the eye had written on dev by 20 November 2026, word for word.
    expect(CAUSE_TALK.test("Those gains lifted times shown over the last seven days to 228,614, up from 193,221 the seven days before.")).toBe(true);
    expect(CAUSE_TALK.test("That drop brought Paid Search down to 1,099 visits from 1,976 in September, cutting its conversions in half.")).toBe(true);
    expect(CAUSE_TALK.test("Conversions fell because of Google's update.")).toBe(true);
    // What the figures show, or a cause offered as a possibility, stands.
    for (const fine of [
      "20 searches climbed five places or more that day, while only 4 fell.",
      "Google's November core update barely shook your pages, moving places 3.2 against 3.3 before it.",
      "Those gains could have lifted times shown: worth checking on Pages.",
      "Times shown rose to 228,614, and clicks rose to 1,436.",
    ]) expect(CAUSE_TALK.test(fine), fine).toBe(false);
    const facts = factsByKey(factsOf(ask));
    const answer = { says: ["Conversions fell to [[conv.total.now]].", "That drop brought purchases down to [[conv.purchases.now]]."], steps: [] };
    expect(seesFrom(answer, facts, links)).toMatchObject({ ok: false, why: expect.stringContaining("said one figure caused another") });
    expect(seesFrom(answer, facts, links, { salvage: true })).toMatchObject({ ok: true, says: [expect.stringContaining("Conversions fell")] });
  });

  test("a remark naming no figure that points back goes with the sentence left off before it (Volatility, 2026-11-20)", () => {
    const facts = factsByKey(factsOf(ask));
    const tooLong = "Your fastest-climbing searches, such as heritage brass light switches and frelan hardware door handles, jumped well onto page two of Google this week.";
    const remark = "Sitting on page two means they are shown more often, though people are not clicking them yet.";
    expect(seesFrom({ says: ["Conversions fell to [[conv.total.now]].", tooLong, remark], steps: [] }, facts, links, { salvage: true }))
      .toMatchObject({ ok: true, says: ["Conversions fell to 28,623."] });
    // With the sentence before it kept, it has something to point at, and stands.
    const kept = seesFrom({ says: ["Conversions fell to [[conv.total.now]].", "Searches on page two are shown more often.", remark], steps: [] }, facts, links, { salvage: true });
    expect(kept).toMatchObject({ ok: true, says: [expect.any(String), expect.any(String), expect.stringContaining("Sitting on page two")] });
    // A sentence with a figure of its own, after one left off, stands: its "they" has something in it to point at.
    expect(seesFrom({ says: ["Conversions fell to [[conv.total.now]].", tooLong, "Purchases fell to [[conv.purchases.now]], though they were shown more."], steps: [] }, facts, links, { salvage: true }))
      .toMatchObject({ ok: true, says: [expect.any(String), expect.stringContaining("Purchases fell")] });
  });

  test("a short lead-in before a colon is cut off, and what follows stands (Volatility, 2026-11-20)", () => {
    expect(withoutLeadIn("Positive gains dominate: 20 searches climbed five places or more on 18 Nov, while 4 fell.")).toBe("20 searches climbed five places or more on 18 Nov, while 4 fell.");
    expect(withoutLeadIn("Gains: [[f1.value]] searches climbed five places or more.")).toBe("[[f1.value]] searches climbed five places or more.");
    // A long one, one naming a figure, a time, an address, or too little after it, is left as written.
    for (const kept of [
      "The biggest drop is at the basket: 14% of visits added items, but only 6% began checkout.",
      "On [[f3.value]] days: the score moved more than usual.",
      "Collected at 04:00 each night, as Google sends them.",
      "Read from https://example.com/page, as Google sends it.",
      "Positive gains: up again.",
    ]) expect(withoutLeadIn(kept), kept).toBe(kept);
    const facts = factsByKey(factsOf(ask));
    expect(seesFrom({ says: ["Big news: conversions fell to [[conv.total.now]]."], steps: [] }, facts, links)).toMatchObject({ ok: true, says: ["Conversions fell to 28,623."] });
  });

  test("words that leave out a finding to cover go back; naming one of its figures covers it", () => {
    const finding: Array<[string, Fact]> = [["f1.rate", { key: "f1.rate", value: 9.2, unit: "percent", source: "analytics", label: "Paid Search buying" }], ["f1.siteRate", { key: "f1.siteRate", value: 3.4, unit: "percent", source: "analytics", label: "the website buying" }]];
    const facts = new Map([...factsByKey(factsOf(ask)), ...finding]);
    const mustCover = [{ keys: ["f1.rate", "f1.siteRate"], words: "Paid Search buys at 9.2%." }];
    expect(seesFrom({ says: ["[[conv.purchases.now]] purchases last month."], steps: [] }, facts, links, { mustCover })).toMatchObject({ ok: false, why: expect.stringContaining("It left out a finding: \"Paid Search buys at 9.2%.\"") });
    expect(seesFrom({ says: ["[[f1.rate]] of Paid Search visits bought, against [[f1.siteRate]] across the website."], steps: [] }, facts, links, { mustCover })).toMatchObject({ ok: true });
  });
});

describe("tracking advice and who writes (Anthony, 2026-10-30: \"the advice is still really shit\")", () => {
  test("with nothing wrong in tracking health, words about tracking or about changing what counts go back", () => {
    const facts = factsByKey(factsOf(ask));
    const quiet = { noTrackingTalk: true };
    for (const words of [
      "[[conv.total.now]] conversions are recorded because basket additions count as goals.",
      "[[conv.purchases.now]] checkout completes double-count alongside tracked purchases.",
    ]) expect(seesFrom({ says: [words], steps: [] }, facts, links, quiet)).toMatchObject({ ok: false, why: expect.stringContaining("tracking health found nothing wrong") });
    for (const step of ["Stop counting basket additions as conversions.", "Remove duplicate checkout tracking."]) {
      expect(seesFrom({ says: ["[[conv.total.now]] conversions."], steps: [{ words: step, link: 0 }] }, facts, links, quiet)).toMatchObject({ ok: false, why: expect.stringContaining("advised on tracking") });
    }
    // Saying what counts, as the page does, is not advice; and with a fault found, tracking may be spoken of.
    expect(seesFrom({ says: ["[[conv.total.now]] conversions; newsletter sign-ups count as conversions."], steps: [] }, facts, links, quiet)).toMatchObject({ ok: true });
    expect(seesFrom({ says: ["[[conv.purchases.now]] checkout completes double-count alongside tracked purchases."], steps: [] }, facts, links)).toMatchObject({ ok: true });
  });

  test("a page about conversions goes to the Measurement specialist only when tracking health found a fault that breaks its figures", () => {
    expect(writerFor("googleAnalytics.conversions", [])).toBe("INSIGHTS_CONVERSION");
    expect(writerFor("googleAnalytics.event:purchase", [])).toBe("INSIGHTS_CONVERSION");
    expect(writerFor("googleAnalytics.conversions", ["nothing is counted as a conversion yet"])).toBe("INSIGHTS_MEASUREMENT");
    expect(writerFor("googleAnalytics.channels", ["nothing is counted as a conversion yet"])).toBe("INSIGHTS_CONVERSION");
  });

  test("only faults that break the conversion figures count; housekeeping never lets tracking in", async () => {
    const { seriousFaults } = await import("./seesAsk");
    expect(seriousFaults(["NO_VALUE", "TOO_MUCH_UNKNOWN", "STRANGERS", "COUNTED_AGAIN", "NEVER_HAPPENS"])).toEqual([]);
    expect(seriousFaults(["NO_VALUE", "SOMETHING_ELSE"])).toEqual(["a conversion is really something else, counting day for day with another event"]);
  });
});

describe("a saved bubble and the page's figures (S3)", () => {
  test("stands only while every figure is the same, key for key and value for value", async () => {
    const { sameFigures } = await import("./seesAsk");
    const now = [{ key: "a", value: 1 }, { key: "b", value: 2 }];
    expect(sameFigures(now, [{ key: "b", value: 2 }, { key: "a", value: 1 }])).toBe(true);
    expect(sameFigures(now, [{ key: "a", value: 1 }, { key: "b", value: 3 }])).toBe(false);
    expect(sameFigures(now, [{ key: "a", value: 1 }])).toBe(false);
    expect(sameFigures(undefined, now)).toBe(false);
  });
});

describe("the eval grading (stronger-agents-plan-2026-10-30.md A6)", () => {
  test("Anthony's figures are graded by whether the bubble names them", async () => {
    const { gradeSees, numbersIn } = await import("./seesAsk");
    expect(numbersIn("1,258 purchases, 3.5% of 36,459 visits, worth £104,165")).toEqual(["1258", "3.5", "36459", "104165"]);
    expect(gradeSees(["1,258 purchases, up from 1,091"], ["1,258 purchases last month, up from 1,091."])).toMatchObject({ score: 1 });
    expect(gradeSees(["1,258 purchases, up from 1,091"], ["28,623 conversions."])).toMatchObject({ score: 0, notes: expect.arrayContaining([expect.stringContaining("Not named: 1258, 1091.")]) });
    expect(gradeSees(["1,258 purchases, up from 1,091"], ["1,258 purchases."])).toMatchObject({ score: 0.5 });
    expect(gradeSees(["Nothing to worry about this month."], ["28,623 conversions."])).toMatchObject({ score: 1 });
    expect(gradeSees(["Nothing to worry about this month."], [])).toMatchObject({ score: 0 });
  });
});

describe("a name the page hands over may hold numbers (eye-code-first-brief-plan-2026-11-07.md)", () => {
  // Services names its groups by their numbers (Anthony): a writer naming one has typed no figure.
  const group = "30 visits or more, and under 1.6 events for every 100";

  test("the page's names with numbers in them, never a figure's key", () => {
    expect(namesWithNumbersIn({ groups: [{ name: group, visits: "1,309 [[page.groups.x.visits]]" }], names: { usualHalfHour: "A usual half hour" } })).toEqual([group]);
  });

  test("taken out however the writer joins its words; a number typed beside it is still found", () => {
    expect(withoutNames("The group with 30 visits or more and under 1.6 events for every 100 visits", [group])).not.toMatch(/30|1\.6/);
    expect(withoutNames("About 40 of them sit in 30 visits or more, and under 1.6 events for every 100", [group])).toMatch(/40/);
  });

  test("a product's name said in part keeps its numbers as the name's (Products, 21 November 2026)", () => {
    const names = ["Eurospec Grade 11 Ball Bearing Hinge – Pair-Antique Brass-Square", "Eclipse 1838 Pattern Steel Fixed Pin Butt Hinge – Pair-Self Colour Steel-102mm", "Frelan 5mm Plain Spindle - 100 x 5mm", "Set of 4 Hooks"];
    for (const said of [
      "Eurospec Grade 11 Ball Bearing Hinge had [[f1.value]] of added items left in baskets.",
      "Eclipse 1838 Pattern Steel Butt Hinge rose from [[f4.before]] to [[f4.now]] items bought.",
      "Your Frelan Plain Spindle 100 fell to [[f5.now]] items bought.",
    ]) expect(withoutNames(said, names), said).not.toMatch(/\b(11|1838|100)\b/);
    // A figure typed beside the name is still a figure; so is a number beside a small joining word.
    expect(withoutNames("Eclipse 1838 Pattern Steel Butt Hinge rose to 200 items.", names)).toMatch(/200/);
    expect(withoutNames("Hooks rose, with a set of 4 more sold.", names)).toMatch(/4/);
  });

  test("the checker passes a sentence naming the group, and still sends back one that types a figure", () => {
    const facts = factsByKey([{ key: "page.groups.x.visits", value: 1309, unit: "count", source: "analytics", label: "the group's visits" }]);
    const links = [{ label: "Services", href: "/app/analytics/x/services" }];
    const answer = (line: string) => ({ says: [line], steps: [{ words: "Look at the pages in that group first.", link: 0 }] });
    expect(seesFrom(answer("The group with 30 visits or more and under 1.6 events for every 100 visits had [[page.groups.x.visits]] visits."), facts, links, { namesWithNumbers: [group] }).ok).toBe(true);
    expect(seesFrom(answer("About 40 services had [[page.groups.x.visits]] visits."), facts, links, { namesWithNumbers: [group] }).ok).toBe(false);
  });
});

describe("the code-first brief's tidy (eye-code-first-brief-plan-2026-11-07.md)", () => {
  const figure = (key: string, unit: "count" | "percent" | "score", label: string) => [key, { key, unit, label }] as const;
  const figures = new Map([
    figure("f2.value", "percent", "Services: share of all events"),
    figure("f3.now", "percent", "AI Agency: share of all visits"),
    figure("f4.value", "score", "AI Agency: events for every 100 visits"),
    figure("page.servicesDots.services.AI_Agency.forEvery100", "count", "page · servicesDots · services · AI Agency · forEvery100"),
  ]);

  test("a % typed after a key that brings its own is taken off; after a plain number it stays, as the writer's own", () => {
    const tidied = withoutTypedUnits({ says: ["Services got [[f2.value]]% of all events.", "People scroll [[page.x.scroll]]% down."], steps: [{ words: "See [[f3.now]] % more", link: 0 }] }, figures) as { says: string[]; steps: Array<{ words: string }> };
    expect(tidied.says).toEqual(["Services got [[f2.value]] of all events.", "People scroll [[page.x.scroll]]% down."]);
    expect(tidied.steps[0].words).toBe("See [[f3.now]] more");
  });

  test("a rate for every 100 visits is never a percentage: its % goes before \"for every 100\", and is said as \"in every 100\" elsewhere", () => {
    const tidied = withoutTypedUnits({ says: [
      "AI Agency makes only [[f4.value]]% events for every 100 visits.",
      "However, AI Agency only turns [[page.servicesDots.services.AI_Agency.forEvery100]]% of its visits into events.",
    ] }, figures) as { says: string[] };
    expect(tidied.says).toEqual([
      "AI Agency makes only [[f4.value]] events for every 100 visits.",
      "However, AI Agency only turns [[page.servicesDots.services.AI_Agency.forEvery100]] in every 100 of its visits into events.",
    ]);
  });
});

describe("a good first answer stands on the code-first brief (eye-code-first-brief-plan-2026-11-07.md)", () => {
  const step = { words: "See it", link: "Channels", href: "/x" };
  test("with three sentences and two steps left once its faulty parts are off, it stands; with fewer, or failing, it goes back", () => {
    expect(firstAnswerStands({ ok: true, says: ["a", "b", "c"], steps: [step, step], left: ["A step ran past 20 words."] })).toBe(true);
    expect(firstAnswerStands({ ok: true, says: ["a", "b"], steps: [step, step] })).toBe(false);
    expect(firstAnswerStands({ ok: true, says: ["a", "b", "c"], steps: [step] })).toBe(false);
    expect(firstAnswerStands({ ok: false, why: "It left out a finding." })).toBe(false);
  });
});

describe("the reader is spoken to (Anthony, 17 November 2026, on the Pages eye's first press)", () => {
  test("the dates before by their name, where they are a whole month", () => {
    expect(beforeNamed("2026-10-01", "2026-10-31", "lastMonth")).toEqual({ dates: "2026-09-01 to 2026-09-30", name: "September" });
    expect(beforeNamed("2026-01-01", "2026-01-31", "lastMonth")).toEqual({ dates: "2025-12-01 to 2025-12-31", name: "December 2025" });
    expect(beforeNamed("2026-11-09", "2026-11-15", "lastWeek")).toEqual({ dates: "2026-11-02 to 2026-11-08" });
  });

  test("part of a month is never said as the whole of it", () => {
    expect(beforeNamed("2026-12-01", "2026-12-16", "thisMonth")).toEqual({ dates: "2026-11-01 to 2026-11-16", name: "the same days of November" });
    expect(beforeNamed("2027-01-01", "2027-01-10", "thisMonth")).toEqual({ dates: "2026-12-01 to 2026-12-10", name: "the same days of December 2026" });
    const part = "the same days of November";
    for (const [said, full] of [
      ["Your website had 136 views, down from 170 in November.", "Your website had 136 views, down from 170 in the same days of November."],
      ["Views fell 20% against November.", "Views fell 20% against the same days of November."],
      ["Views fell from 170 in the same days of November.", "Views fell from 170 in the same days of November."],
      // A date, and an update by its name, are left as they are.
      ["Views fell on 3 November.", "Views fell on 3 November."],
      ["Clicks fell in November 2026 core update days.", "Clicks fell in November 2026 core update days."],
    ] as const) expect(partMonthSaid(said, part), said).toBe(full);
    // A whole month keeps its plain name.
    expect(partMonthSaid("Down from 170 in November.", "November")).toBe("Down from 170 in November.");
    // A figure that is the whole of November's keeps its month (Insights' page, 19 December 2026).
    expect(partMonthSaid("Impressions rose to 17,398 in November from 7,678 a year back.", part, [{ label: "AI Agency: impressions in November 2026" }])).toBe("Impressions rose to 17,398 in November from 7,678 a year back.");
    const verdict = seesFrom({ says: ["Conversions fell to [[conv.total.now]] from [[conv.total.before]] in November."], steps: [] }, factsByKey(factsOf(ask)), links, { beforeName: part });
    expect(verdict).toMatchObject({ ok: true, says: ["Conversions fell to 28,623 from 31,880 in the same days of November."] });
  });

  test("\"earlier\" at a clause's end is said by the dates' name, and \"our\" is the reader's own", () => {
    expect(spoken({ text: "All your pages had 8,714 clicks, down from 9,393 earlier." }, "September").text).toBe("All your pages had 8,714 clicks, down from 9,393 in September.");
    expect(spoken({ text: "Clicks came earlier in the day." }, "September").text).toBe("Clicks came earlier in the day.");
    expect(spoken({ text: "Our two main blog guides both grew, as our blog did." }).text).toBe("Your two main blog guides both grew, as your blog did.");
    // Without a name, "earlier" stays: the writer was told to name them.
    expect(spoken({ text: "Down from 9,393 earlier." }).text).toBe("Down from 9,393 earlier.");
    const verdict = seesFrom({ says: ["Conversions fell to [[conv.total.now]], from fewer earlier."], steps: [{ words: "Check our funnel.", link: 1 }] }, factsByKey(factsOf(ask)), links, { beforeName: "September" });
    expect(verdict).toMatchObject({ ok: true, says: ["Conversions fell to 28,623, from fewer in September."], steps: [{ words: "Check your funnel." }] });
  });
});

/**
 * The four slips in Neon's first answers on dev, 21 November 2026 (Anthony: "What do we need to do to improve
 * this", then "Do it"): each caught in code, as the writer is already told not to make them.
 */
describe("Neon's slips (21 November 2026)", () => {
  const finding: Array<[string, Fact]> = [
    ["f1.value", { key: "f1.value", value: 94.1, unit: "percent", source: "analytics", label: "the hinge's items left in baskets" }],
    ["f1.mean", { key: "f1.mean", value: 66.7, unit: "percent", source: "analytics", label: "other products' items left in baskets" }],
    ["f4.now", { key: "f4.now", value: 200, unit: "count", source: "analytics", label: "items bought" }],
    ["f4.before", { key: "f4.before", value: 0, unit: "count", source: "analytics", label: "items bought the month before" }],
  ];
  const facts = new Map([...factsByKey(factsOf(ask)), ...finding]);
  const first = "Conversions fell to [[conv.total.now]] from [[conv.total.before]].";

  test("a finding that tells the reader what to do is left off past the first sentence, and sends the words back as the first", () => {
    const told = "Open Insights' Keyword cannibalisation to see which page should own each search.";
    expect(seesFrom({ says: [first, told], steps: [] }, facts, links)).toEqual({ ok: true, says: ["Conversions fell to 28,623 from 31,880."], steps: [] });
    expect(seesFrom({ says: [first, told], steps: [] }, facts, links, { salvage: true })).toMatchObject({ ok: true, left: [expect.stringContaining("belongs in the steps")] });
    expect(seesFrom({ says: ["Check why conversions fell to [[conv.total.now]]."], steps: [] }, facts, links)).toMatchObject({ ok: false, why: expect.stringContaining("belongs in the steps") });
    // A finding that only starts with such a word in another sense is no order.
    expect(sentenceSlip("Seen from phones, [[conv.total.now]] conversions came.", ["conv.total.now"], facts)).toBeNull();
  });

  test("a sentence saying something moved with no figure is left off; one that moves nothing, or has its figure, stands", () => {
    for (const bare of ["New searches also fell against September, leaving your website showing for fewer searches overall.", "Your buying searches also dropped in clicks, with big terms like door handles sitting on page two."]) {
      expect(MOVED.test(bare), bare).toBe(true);
      expect(seesFrom({ says: [first, bare], steps: [] }, facts, links), bare).toEqual({ ok: true, says: ["Conversions fell to 28,623 from 31,880."], steps: [] });
    }
    const kept = seesFrom({ says: [first, "Most of them are cupboard handles.", "Purchases rose to [[conv.purchases.now]]."], steps: [] }, facts, links);
    expect(kept).toMatchObject({ ok: true, says: [expect.any(String), "Most of them are cupboard handles.", "Purchases rose to 1,258."] });
  });

  test("a part after \"while\" or \"but\" saying something moved with no figure is cut, and the figured part stands", () => {
    expect(withoutBareContrast("Non-brand clicks fell [[a]] to [[b]] against the month before, while brand clicks rose.")).toBe("Non-brand clicks fell [[a]] to [[b]] against the month before.");
    expect(withoutBareContrast("Your searches in the top three rose slightly to [[a]], while places four to ten slipped.")).toBe("Your searches in the top three rose slightly to [[a]].");
    // A part with its own figure, a number typed in it, nothing moving, or nothing figured before it: as written.
    for (const kept of [
      "Conversions fell to [[a]], while purchases rose to [[b]].",
      "[[a]] searches climbed five places or more that day, while only 4 fell.",
      "Visits fell to [[a]], while phones led the way.",
      "Organic Search fell in visits, while AI Agency grew.",
    ]) expect(withoutBareContrast(kept), kept).toBe(kept);
    expect(seesFrom({ says: ["Conversions fell to [[conv.total.now]] from [[conv.total.before]], while purchases rose."], steps: [] }, facts, links))
      .toEqual({ ok: true, says: ["Conversions fell to 28,623 from 31,880."], steps: [] });
  });

  test("a figure said without the one it is set against is left off; said together they stand", () => {
    const alone = "Other products left [[f1.mean]] of added items in baskets.";
    expect(seesFrom({ says: [first, alone], steps: [] }, facts, links)).toEqual({ ok: true, says: ["Conversions fell to 28,623 from 31,880."], steps: [] });
    expect(seesFrom({ says: [first, "Your hinge had [[f1.value]] of added items left in baskets, against [[f1.mean]] for your other products."], steps: [] }, facts, links))
      .toMatchObject({ ok: true, says: [expect.any(String), "Your hinge had 94.1% of added items left in baskets, against 66.7% for your other products."] });
    expect(sentenceSlip("Items bought were [[f4.before]] in September.", ["f4.before"], facts)).toContain("set against");
    expect(sentenceSlip("Items bought rose to [[f4.now]] from [[f4.before]].", ["f4.now", "f4.before"], facts)).toBeNull();
    // A figure from the dates before with nothing of now's on the page to set it against stands.
    expect(sentenceSlip("Visits were [[v.before]] in September.", ["v.before"], facts)).toBeNull();
  });

  test("a press on a menu period is told the month before by name, as one on dates picked by hand is", () => {
    // On 21 November 2026, Last month is October, and the month before it September.
    expect(datesBeforeFor({ period: "lastMonth" }, "2026-11-21")).toEqual({ dates: "2026-09-01 to 2026-09-30", name: "September" });
    // In February, Last month is January and the month before it in another year, so it carries its year.
    expect(datesBeforeFor({ period: "lastMonth" }, "2026-02-10")).toEqual({ dates: "2025-12-01 to 2025-12-31", name: "December 2025" });
    // Dates a press carries win over today's.
    expect(datesBeforeFor({ period: "lastMonth", from: "2026-10-01", to: "2026-10-31" }, "2026-12-15")).toEqual({ dates: "2026-09-01 to 2026-09-30", name: "September" });
    // A period still going carries no last day: part of the month before, never the whole of it (19 December 2026).
    expect(datesBeforeFor({ period: "thisMonth" }, "2026-12-19")).toEqual({ dates: "as many days as this month has so far", name: "the same days of November" });
    expect(datesBeforeFor({ period: "thisMonth" }, "2027-01-02")?.name).toBe("the same days of December 2026");
    expect(datesBeforeFor({ period: "thisMonth" }, "2026-03-31")?.name).toBe("the same days of February");
    expect(datesBeforeFor({ period: "thisWeek" }, "2026-12-17")).toEqual({ dates: "the same days last week" });
    // Dates that are not one whole month have no name; a press with no dates at all has nothing before.
    expect(datesBeforeFor({ period: "lastWeek" }, "2026-11-21")?.name).toBeUndefined();
    expect(datesBeforeFor({ period: "last3Months" }, "2026-11-21")?.name).toBeUndefined();
    expect(datesBeforeFor({ period: "" }, "2026-11-21")).toBeNull();
  });

  test("\"the month before\" is said by the month's name, wherever it sits", () => {
    for (const [said, named] of [
      ["Non-brand clicks fell 9.9% to 1,704 against the month before.", "Non-brand clicks fell 9.9% to 1,704 against September."],
      ["Non-brand searches were shown 541,260 times, up 14.9% on the month before.", "Non-brand searches were shown 541,260 times, up 14.9% on September."],
      ["1,034 items were bought, up from 972 the month before.", "1,034 items were bought, up from 972 in September."],
      ["Whole-website visits fell 4.7% to 35,739 compared to the month before.", "Whole-website visits fell 4.7% to 35,739 compared to September."],
      ["940 conversions came from AI assistants, up from 661 conversions in the span before.", "940 conversions came from AI assistants, up from 661 conversions in September."],
      ["The month before, visits fell to 6,878.", "In September, visits fell to 6,878."],
    ] as const) expect(spoken({ text: said }, "September").text, said).toBe(named);
    // A week or some days have no one name, and stay; without a name, "in the span before" is "before that".
    expect(spoken({ text: "Visits fell to 2,941 from 3,422 the week before." }, "September").text).toBe("Visits fell to 2,941 from 3,422 the week before.");
    expect(spoken({ text: "Up from 0 visits in the span before." }).text).toBe("Up from 0 visits before that.");
    expect(spoken({ text: "Down 9.9% on the month before." }).text).toBe("Down 9.9% on the month before.");
    expect(seesFrom({ says: ["Conversions fell to [[conv.total.now]] from [[conv.total.before]] the month before."], steps: [] }, facts, links, { beforeName: "September" }))
      .toMatchObject({ ok: true, says: ["Conversions fell to 28,623 from 31,880 in September."] });
  });
});

describe("the rules every Ask Hakken answer keeps, on the eye (ask-hakken-one-team-plan-2026-12-08.md, step 1)", () => {
  const facts = factsByKey([
    { key: "vol.top", value: 4.3, unit: "score", source: "searchConsole", label: "How much Google's results moved, out of 10" },
    { key: "conv.total.now", value: 28623, unit: "count", source: "analytics", label: "conversions last month" },
  ]);

  test("a score with no scale goes back, and one that says it stands", () => {
    expect(seesFrom({ says: ["Google's results moved [[vol.top]] on the busiest day."], steps: [] }, facts, links)).toMatchObject({ ok: false, why: expect.stringContaining("with no scale") });
    expect(seesFrom({ says: ["Google's results moved [[vol.top]] out of 10 on the busiest day."], steps: [] }, facts, links)).toMatchObject({ ok: true, says: ["Google's results moved 4.3 out of 10 on the busiest day."] });
  });

  test("enquiries and advice for any website go back, in a sentence or a step", () => {
    expect(seesFrom({ says: ["You had [[conv.total.now]] enquiries last month."], steps: [] }, facts, links)).toMatchObject({ ok: false, why: expect.stringContaining("Say conversions") });
    expect(seesFrom({ says: ["You had [[conv.total.now]] conversions last month."], steps: [{ words: "Keep building helpful content.", link: 0 }] }, facts, links)).toMatchObject({ ok: false, why: expect.stringContaining("A step says") });
  });
});

describe("the figures Jev checks the words against (15 December 2026)", () => {
  const fact = (key: string, label: string, value: number): Fact => ({ key, label, value, unit: "count", source: "searchConsole" });
  test("code's findings come first, then every figure the page handed over, none cut", () => {
    // Insights → Pages → one page handed over 138 figures, its searches first by their keys: cut to 60, Jev never saw how
    // far people scroll, though a line and a step it judged spoke of it.
    const page = Array.from({ length: 70 }, (_, at) => fact(`page.keywords.k${at}.clicks`, `search ${at}: clicks`, at));
    const scroll = fact("page.scroll.pagePercent", "scroll · pagePercent", 39);
    const found = [fact("f1.now", "clicks, this span", 60), fact("f1.before", "clicks, October", 65)];
    const figures = figuresForJudge(found, [...page, scroll]);
    expect(figures.slice(0, 2)).toEqual([{ what: "clicks, this span", value: 60 }, { what: "clicks, October", value: 65 }]);
    expect(figures).toHaveLength(73);
    expect(figures.at(-1)).toEqual({ what: "scroll · pagePercent", value: 39 });
  });
});

describe("claims no figure backs (19 December 2026)", () => {
  const facts = new Map([["f1.value", { key: "f1.value", value: 4, unit: "count" as const, label: "Direct: events" }], ["f2.value", { key: "f2.value", value: 3, unit: "count" as const, label: "Mobile: events" }]]);

  test("leaves off a channel and a device joined where nothing counts the two together", () => {
    expect(sentenceSlip("Most events came from Direct visitors on mobile devices.", [], facts as never)).toContain("joined a channel and a device");
    const both = new Map([["d.value", { key: "d.value", value: 2, unit: "count" as const, label: "Direct on mobile: events" }]]);
    expect(sentenceSlip("Direct visitors on mobile devices did [[d.value]] events.", ["d.value"], both as never)).toBeNull();
    expect(sentenceSlip("Direct made [[f1.value]] events, and [[f2.value]] were on mobile.", ["f1.value", "f2.value"], facts as never)).toBeNull();
  });

  test("leaves off one side set against another with no figure", () => {
    expect(sentenceSlip("More visitors left straight away than in the same days of November, and no one sent a form.", [], facts as never)).toContain("without a figure");
    expect(sentenceSlip("More visitors left straight away without looking around, and no one sent a form.", [], facts as never)).toContain("without a figure");
    expect(sentenceSlip("More visitors left straight away: [[f1.value]].", ["f1.value"], facts as never)).toBeNull();
  });
});
