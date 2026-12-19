import { convexTest } from "convex-test";
import { afterEach, describe, expect, test, vi } from "vitest";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { encryptConnectorToken } from "./connectorTokenCrypto";
import { shiftDay } from "./searchConsoleDays";
import { collectedWebsite } from "@/src/test/googleAnalyticsCollected";
import type { Visit } from "@/src/test/googleAnalyticsFake";
import { useFixedDay } from "@/src/test/realTime";
import { DAY_JOIN, emptyRow, packList } from "./googleAnalyticsLists";
import { AGAIN_A_VISIT, ELSEWHERE_FLOOR, SHOP_STEP_EVENTS, conversionsElsewhere, copiesAmong, countedAgainAVisit, countedTwice, daysAlike, enquiriesUncounted, lookalikeOf, nearlyAlike, neverHappening, somethingElse, timesByDay } from "./googleAnalyticsHealth";

/**
 * Tracking health's bell alerts (docs/plans/active/google-analytics-plan.md
 * §6, GA12): a check that starts failing tells the platform's super admins
 * once — not again while it stays failing, and not again while the same alert
 * waits unread, even when two runs read the same old results (§16: Ronins'
 * alerts reached the bell twice on 2026-10-10).
 */

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;

/** A connected website with nothing ticked, so "nothing counted" fails; one super admin, one company admin. */
async function seeded(t: Harness) {
  return await t.run(async (ctx) => {
    const companyId = await ctx.db.insert("companies", { name: "Acme", createdAt: 1 });
    const superAdminId = await ctx.db.insert("users", { name: "Platform", email: "platform@hakken.test", role: "SUPER_ADMIN", createdAt: 1 });
    const adminId = await ctx.db.insert("users", { name: "Admin", email: "admin@acme-shop.test", role: "ADMIN", companyId, createdAt: 1 });
    const websiteId = await ctx.db.insert("websites", { host: "acme-shop.test", displayHost: "acme-shop.test", firstSeenAt: 1 });
    const siteId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", createdAt: 1 });
    const connectionId = await ctx.db.insert("googleAnalyticsConnections", {
      companyId, companyWebsiteId: siteId, websiteId, status: "CONNECTED", property: "properties/1", propertyName: "Acme",
      stream: "https://www.acme-shop.test", addresses: ["www.acme-shop.test"], otherAddresses: [],
      timeZone: "Europe/London", currency: "GBP", eventsReadAt: 1, listedWith: "EVENT_COUNT_ADDRESSES",
      events: [{ eventName: "generate_lead", counted: false, analyticsValue: null, hakkenValue: null, lastThirtyDays: 0 }],
      createdAt: 1, updatedAt: 1,
    });
    return { superAdminId, adminId, connectionId };
  });
}

const alertsOf = (t: Harness, userId: Id<"users">) =>
  t.run(async (ctx) =>
    (await ctx.db.query("notifications").withIndex("by_user_created", (q) => q.eq("userId", userId)).collect())
      .filter((notice) => notice.kind === "GOOGLE_ANALYTICS_HEALTH"));

describe("tracking health's bell alerts", () => {
  test("a failing check tells the super admins once, never a company's admins", async () => {
    const t = harness();
    const { superAdminId, adminId, connectionId } = await seeded(t);
    await t.mutation(internal.googleAnalyticsHealth.runHealthChecks, { connectionId });
    await t.mutation(internal.googleAnalyticsHealth.runHealthChecks, { connectionId });
    const alerts = await alertsOf(t, superAdminId);
    expect(alerts.map((notice) => notice.title)).toEqual(["acme-shop.test: nothing counts as a conversion"]);
    expect(await alertsOf(t, adminId)).toEqual([]);
  });

  test("the same alert waiting unread is not sent again, even when a run reads no earlier results", async () => {
    const t = harness();
    const { superAdminId, connectionId } = await seeded(t);
    await t.mutation(internal.googleAnalyticsHealth.runHealthChecks, { connectionId });
    // Two runs that both read the results before either was kept look like this.
    await t.run(async (ctx) => await ctx.db.patch(connectionId, { health: undefined }));
    await t.mutation(internal.googleAnalyticsHealth.runHealthChecks, { connectionId });
    expect(await alertsOf(t, superAdminId)).toHaveLength(1);
  });

  test("once read, a check that passes and then fails again tells them again", async () => {
    const t = harness();
    const { superAdminId, connectionId } = await seeded(t);
    await t.mutation(internal.googleAnalyticsHealth.runHealthChecks, { connectionId });
    await t.run(async (ctx) => {
      for (const notice of await ctx.db.query("notifications").collect()) await ctx.db.patch(notice._id, { readAt: 2 });
      const connection = (await ctx.db.get(connectionId))!;
      await ctx.db.patch(connectionId, { events: connection.events!.map((event) => ({ ...event, counted: true, hakkenValue: 100 })) });
    });
    await t.mutation(internal.googleAnalyticsHealth.runHealthChecks, { connectionId });
    await t.run(async (ctx) => {
      const connection = (await ctx.db.get(connectionId))!;
      await ctx.db.patch(connectionId, { events: connection.events!.map((event) => ({ ...event, counted: false })) });
    });
    await t.mutation(internal.googleAnalyticsHealth.runHealthChecks, { connectionId });
    expect(await alertsOf(t, superAdminId)).toHaveLength(2);
  });
});

/**
 * What each conversion really is (docs/plans/active/conversion-checks-plan.md):
 * checks 10 to 12 on ronins.co.uk's shape before 2026-10-13 — "Form sent"
 * built from its link clicks, its real forms (`contact`) uncounted, its chat,
 * phone and email never arriving — and after the fix.
 */
describe("conversions on an address whose conversions don't count (conversion-addresses-plan.md)", () => {
  const week = [
    { host: "www.nec.ac.uk", conversions: 157 },
    { host: "store.nec.ac.uk", conversions: 210 },
    { host: "book.example-bookings.com", conversions: 12 },
    { host: "nec.staging.cm-hosting.com", conversions: 9 },
    { host: "spam.example.org", conversions: ELSEWHERE_FLOOR - 1 },
  ];

  test("a booking page Hakken didn't pick is named, the most first; the website's own, its shop, a copy and a stray test never are", () => {
    expect(conversionsElsewhere(week, "nec.ac.uk", ["store.nec.ac.uk"])).toEqual([{ host: "book.example-bookings.com", conversions: 12 }]);
  });

  test("before the shop counts, it is named first", () => {
    expect(conversionsElsewhere(week, "nec.ac.uk", []).map((entry) => entry.host)).toEqual(["store.nec.ac.uk", "book.example-bookings.com"]);
  });
});

describe("what each conversion really is", () => {
  /** Each event's times a day, as the 30 days' list of each event a day keeps them. */
  const seriesOf = (days: Record<string, Record<string, number>>) =>
    timesByDay(Object.entries(days).flatMap(([day, events]) =>
      Object.entries(events).map(([eventName, times]) => ({ ...emptyRow(`${day}${DAY_JOIN}${eventName}`), times }))));
  const day = (index: number) => `2026-10-${String(index).padStart(2, "0")}`;
  /** Ronins before the fix: a link click most days, "Form sent" the same, a real form now and then. */
  const before: Record<string, Record<string, number>> = Object.fromEntries(Array.from({ length: 12 }, (_, index) => [day(index + 1), {
    click: index % 3 === 0 ? 0 : 1 + (index % 2),
    form_submission: index % 3 === 0 ? 0 : 1 + (index % 2),
    ...(index % 4 === 1 ? { contact: 1 } : {}),
  }]));
  const COUNTED = ["form_submission", "live_chat_event", "phone_number_click", "email_link_click"];

  test("days alike are counted back from the newest day either happened, to the last day they differed", () => {
    const series = seriesOf({ [day(1)]: { a: 2, b: 1 }, [day(2)]: { a: 1, b: 1 }, [day(3)]: {}, [day(4)]: { a: 3, b: 3 } });
    expect(daysAlike(series.get("a")!, series.get("b")!)).toBe(2);
    expect(daysAlike(series.get("a")!, new Map())).toBe(0);
  });

  test("a conversion matching link clicks day for day is really something else; one copying a real enquiry is not", () => {
    expect(somethingElse(COUNTED, seriesOf(before))).toEqual([{ eventName: "form_submission", other: "click", days: 8 }]);
    // Rebuilt from "contact": it copies a real enquiry, and differs from the clicks from the first day after.
    const after: Record<string, Record<string, number>> = { ...before, [day(13)]: { click: 2, contact: 1, form_submission: 1 }, [day(14)]: { click: 1 } };
    expect(somethingElse(COUNTED, seriesOf(after))).toEqual([]);
    // Fewer days alike than the floor say nothing yet.
    expect(somethingElse(["form_submission"], seriesOf({ [day(1)]: { click: 1, form_submission: 1 } }))).toEqual([]);
  });

  test("an enquiry happening uncounted is named the most first, until a counted conversion copies it", () => {
    const year = [
      { eventName: "contact", times: 179 }, { eventName: "click", times: 342 }, { eventName: "form_submission", times: 342 },
      { eventName: "ronins_enquiry_sent", times: 12 }, { eventName: "phone_menu_open", times: 4 },
    ];
    expect(enquiriesUncounted(COUNTED, year, seriesOf(before)).map((row) => row.eventName)).toEqual(["contact", "ronins_enquiry_sent"]);
    // Rebuilt from "contact": "Form sent" matches it on the newest day it happened, so it is counted.
    const after = { ...before, [day(13)]: { click: 2, contact: 1, form_submission: 1 } };
    expect(enquiriesUncounted(COUNTED, year, seriesOf(after)).map((row) => row.eventName)).toEqual(["ronins_enquiry_sent"]);
    // Ticked, it is counted as itself.
    expect(enquiriesUncounted([...COUNTED, "contact", "ronins_enquiry_sent"], year, seriesOf(before))).toEqual([]);
  });

  test("an uncounted event copying link clicks is no enquiry, however it is named", () => {
    // Ronins on 2026-10-13: "contact" counted, "Form sent" not, and still its link clicks in the days kept —
    // check 11 advised counting it, which would have priced 209 link clicks as enquiries for the year.
    const year = [{ eventName: "contact", times: 68 }, { eventName: "click", times: 209 }, { eventName: "form_submission", times: 209 }];
    const counted = ["contact", "live_chat_event", "phone_number_click", "email_link_click"];
    expect(enquiriesUncounted(counted, year, seriesOf(before))).toEqual([]);
    expect(lookalikeOf("form_submission", seriesOf(before))).toEqual({ other: "click", days: 8 });
    // Rebuilt from "contact", it differs from the clicks from the first day after, and is not named as them.
    const after = { ...before, [day(13)]: { click: 2, contact: 1, form_submission: 1 } };
    expect(lookalikeOf("form_submission", seriesOf(after))).toBeNull();
    // An event never an enquiry is never another's lookalike.
    expect(lookalikeOf("click", seriesOf(before))).toBeNull();
  });

  test("listed events counting the same day for day are paired for Choose what counts, the first in the list's order named", () => {
    // conversions-back-in-time-plan.md BT5: "Form sent" rebuilt from "contact" counts the same from then on.
    const after = seriesOf({
      [day(13)]: { click: 2, contact: 1, form_submission: 1 }, [day(14)]: { click: 1 },
      [day(15)]: { contact: 2, form_submission: 2 }, [day(16)]: { contact: 1, form_submission: 1, click: 3 },
    });
    expect(copiesAmong(["form_submission", "live_chat_event", "contact"], after)).toEqual([{ eventName: "form_submission", of: "contact" }]);
    // Fewer days alike than three say nothing.
    expect(copiesAmong(["form_submission", "contact"], seriesOf({ [day(13)]: { contact: 1, form_submission: 1 } }))).toEqual([]);
  });

  test("two events counting nearly the same every day are one thing counted twice, though a day or two sets them apart (fix 7)", () => {
    // More Handles, October 2026: each sale as purchase and as checkout_complete, 1,205 and 1,218, a few apart most days.
    // Matching day for day only, check 14 never said so.
    const sales = seriesOf(Object.fromEntries(Array.from({ length: 20 }, (_, index) => [day(index + 1), {
      purchase: 38 + (index % 5), checkout_complete: 38 + (index % 5) + (index % 4 === 0 ? 1 : 0), add_to_cart: 560 + index,
    }])));
    expect(nearlyAlike(sales.get("purchase")!, sales.get("checkout_complete")!)).toBe(true);
    expect(copiesAmong(["purchase", "checkout_complete", "add_to_cart"], sales)).toEqual([{ eventName: "purchase", of: "checkout_complete" }]);
    // Two events of a like size that move apart day by day aren't one thing.
    const apart = seriesOf(Object.fromEntries(Array.from({ length: 20 }, (_, index) => [day(index + 1), { purchase: index % 2 === 0 ? 20 : 60, newsletter_sign_ups: index % 2 === 0 ? 60 : 20 }])));
    expect(nearlyAlike(apart.get("purchase")!, apart.get("newsletter_sign_ups")!)).toBe(false);
    // Too few to judge: a handful on a few days could match by chance.
    const few = seriesOf({ [day(1)]: { a: 1, b: 1 }, [day(2)]: { a: 2, b: 2 }, [day(5)]: { a: 1, b: 2 } });
    expect(nearlyAlike(few.get("a")!, few.get("b")!)).toBe(false);
  });

  test("two events that matched for a month are still one thing after one of them starts to miss some (18 December 2026)", () => {
    // Each sale as purchase and as checkout_complete, a few apart a day to 23 November, then purchase missing one in five.
    const at = (back: number) => new Date(Date.parse("2026-12-10T00:00:00Z") - back * 86_400_000).toISOString().slice(0, 10);
    const sales = (missedFor: number) => seriesOf(Object.fromEntries(Array.from({ length: 70 }, (_, back) => {
      const orders = 35 + (back % 6);
      return [at(back), { checkout_complete: orders, purchase: back < missedFor ? Math.round(orders * 0.78) : orders - (back % 5 === 0 ? 1 : 0), newsletter_sign_ups: 20 + ((back * 13) % 40) }];
    })));
    const listed = ["purchase", "checkout_complete", "newsletter_sign_ups"];
    expect(copiesAmong(listed, new Map([...sales(17)].map(([name, days]) => [name, new Map([...days].filter(([day]) => day > at(30)))])))).toEqual([]);
    expect(countedTwice(listed, sales(17), "2026-12-10")).toEqual([{ eventName: "purchase", of: "checkout_complete" }]);
    // One that has all but stopped isn't counting the other's any more.
    const stopped = sales(17);
    stopped.set("purchase", new Map([...stopped.get("purchase")!].map(([day, times]) => [day, day > at(30) ? 1 : times])));
    expect(countedTwice(listed, stopped, "2026-12-10")).toEqual([]);
  });

  test("a shop's steps before a sale are never conversions: adding to a basket or starting checkout (fix 7)", () => {
    for (const step of ["add_to_cart", "begin_checkout", "view_cart", "view_item"]) expect(SHOP_STEP_EVENTS.has(step)).toBe(true);
    for (const real of ["purchase", "generate_lead", "contact_us_submit", "newsletter_sign_ups"]) expect(SHOP_STEP_EVENTS.has(real)).toBe(false);
  });

  test("a conversion silent for 90 days on a busy website never happens; a quiet one is judged on 12 months", () => {
    const quarter = new Map([["form_submission", 21]]);
    expect(neverHappening(COUNTED, { visits: 750, times: quarter }, null))
      .toEqual({ names: ["live_chat_event", "phone_number_click", "email_link_click"], days: 90 });
    const year = new Map([["form_submission", 60], ["phone_number_click", 2]]);
    expect(neverHappening(COUNTED, { visits: 120, times: quarter }, year)).toEqual({ names: ["live_chat_event", "email_link_click"], days: 365 });
    // Neither list kept yet: nothing is guessed.
    expect(neverHappening(COUNTED, null, null)).toEqual({ names: [], days: 365 });
  });
});

describe("Events counted twice", () => {
  test("every run keeps the check, and nothing counted has nothing to count twice", async () => {
    const t = harness();
    const { connectionId } = await seeded(t);
    await t.mutation(internal.googleAnalyticsHealth.runHealthChecks, { connectionId });
    const connection = await t.run((ctx) => ctx.db.get(connectionId));
    const check = connection?.health?.checks.find((one) => one.check === "COUNTED_TWICE");
    expect(check).toMatchObject({ check: "COUNTED_TWICE", passing: true, names: [], others: [] });
    // Fifteen since 21 November 2026: a shop's steps counted as conversions (fix 7), passing with none counted.
    expect(connection?.health?.checks).toHaveLength(15);
    expect(connection?.health?.checks.find((one) => one.check === "STEP_COUNTED")).toMatchObject({ passing: true, names: [] });
  });
});

describe("days with no visits", () => {
  /** A website whose total of visits is held for 60 days to 17 December, none on the days named. */
  async function stoppedOn(quiet: readonly string[]) {
    const t = harness();
    const { connectionId } = await seeded(t);
    const newest = "2026-12-17";
    await t.run(async (ctx) => {
      await ctx.db.patch(connectionId, { newestDay: newest });
      const { companyWebsiteId } = (await ctx.db.get(connectionId))!;
      for (let back = 59; back >= 0; back -= 1) {
        const day = shiftDay(newest, -back);
        const [packed] = packList("total", quiet.includes(day) ? [] : [{ ...emptyRow("website"), visits: 40 }], ["generate_lead"]);
        await ctx.db.insert("googleAnalyticsDays", { companyWebsiteId, list: "total", device: "", day, part: 0, ...packed, fetchedAt: 1 });
      }
    });
    await t.mutation(internal.googleAnalyticsHealth.runHealthChecks, { connectionId });
    return await t.run(async (ctx) => (await ctx.db.get(connectionId))!.health!.checks.find((one) => one.check === "TRACKING_STOPPED")!.passing);
  }
  const last = (days: number) => Array.from({ length: days }, (_, at) => shiftDay("2026-12-17", -at));

  test("the code coming off is found on its first settled day, and still said a day, a week and a month on (18 December 2026)", async () => {
    expect(await stoppedOn([])).toBe(true);
    for (const days of [3, 4, 10, 33]) expect([days, await stoppedOn(last(days))]).toEqual([days, false]);
    // Figures for the two newest days are still coming in.
    expect(await stoppedOn(last(2))).toBe(true);
  });

  test("one quiet day in the weeks before doesn't hide it, and a website often quiet is not one that stopped", async () => {
    expect(await stoppedOn([...last(3), "2026-12-08"])).toBe(false);
    expect(await stoppedOn([...last(3), "2026-12-08", "2026-12-05"])).toBe(true);
    // A day with none that isn't the newest settled one: the code is on.
    expect(await stoppedOn(["2026-11-12"])).toBe(true);
  });
});

describe("where visitors came from", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  /** 60 days to 17 October: nine visits a day landing on the home page, and one with no first page. */
  function oneInTen(): Visit[] {
    const visit = { device: "desktop", channel: "Direct", source: "(direct)", page: "/", engaged: 1, seconds: 10, views: 1 };
    return Array.from({ length: 60 }, (_, at) => shiftDay("2026-10-17", -at)).flatMap((date): Visit[] => [
      { ...visit, date, landing: "/", sessions: 9 },
      { ...visit, date, landing: "(not set)", sessions: 1 },
    ]);
  }

  test("the visits with no first page are out of their own dates' visits, never this month's out of 30 days' (ronins.co.uk, 18 December 2026)", async () => {
    useFixedDay("2026-10-18");
    vi.setSystemTime(Date.parse("2026-10-18T09:30:00Z"));
    vi.stubEnv("CONNECTOR_TOKEN_ENCRYPTION_KEY", Buffer.from(new Uint8Array(32).fill(7)).toString("base64"));
    vi.stubEnv("SEARCH_CONSOLE_GOOGLE_CLIENT_ID", "sc-client.apps.googleusercontent.com");
    vi.stubEnv("SEARCH_CONSOLE_GOOGLE_CLIENT_SECRET", "sc-secret");
    const t = harness();
    const { connectionId } = await collectedWebsite(t, oneInTen(), encryptConnectorToken, { firstNight: false });
    const unknown = async () => {
      await t.mutation(internal.googleAnalyticsHealth.runHealthChecks, { connectionId });
      return await t.run(async (ctx) => (await ctx.db.get(connectionId))!.health!.checks.find((one) => one.check === "TOO_MUCH_UNKNOWN")!);
    };
    // The last 30 days: 30 of 300. It read 17 of them, this month's, out of all 300: 6 in 100.
    expect(await unknown()).toMatchObject({ passing: false, names: ["FIRST_PAGE"], count: 30, share: 0.1 });
    // A website that holds no first pages by the day: its newest month's, out of that month's own visits.
    await t.run(async (ctx) => {
      for (const day of await ctx.db.query("googleAnalyticsDays").collect()) if (day.list === "landingKind") await ctx.db.delete(day._id);
    });
    expect(await unknown()).toMatchObject({ passing: false, count: 17, share: 0.1 });
  });

  test("a visit Google left Unassigned counts as Channels shows it: an assistant's has a channel, the rest haven't", async () => {
    useFixedDay("2026-10-18");
    vi.setSystemTime(Date.parse("2026-10-18T09:30:00Z"));
    vi.stubEnv("CONNECTOR_TOKEN_ENCRYPTION_KEY", Buffer.from(new Uint8Array(32).fill(7)).toString("base64"));
    vi.stubEnv("SEARCH_CONSOLE_GOOGLE_CLIENT_ID", "sc-client.apps.googleusercontent.com");
    vi.stubEnv("SEARCH_CONSOLE_GOOGLE_CLIENT_SECRET", "sc-secret");
    const t = harness();
    // Ten visits a day: seven typed in, one from ChatGPT and two from nowhere Google knows, the last three all Unassigned.
    const visit = { device: "desktop", page: "/", landing: "/", engaged: 1, seconds: 10, views: 1 };
    const days = Array.from({ length: 60 }, (_, at) => shiftDay("2026-10-17", -at)).flatMap((date): Visit[] => [
      { ...visit, date, channel: "Direct", source: "(direct)", sessions: 7 },
      { ...visit, date, channel: "Unassigned", source: "chatgpt.com", sessions: 1 },
      { ...visit, date, channel: "Unassigned", source: "(not set)", sessions: 2 },
    ]);
    const { connectionId } = await collectedWebsite(t, days, encryptConnectorToken, { firstNight: false });
    await t.mutation(internal.googleAnalyticsHealth.runHealthChecks, { connectionId });
    const checks = await t.run(async (ctx) => (await ctx.db.get(connectionId))!.health!.checks);
    expect(checks.find((one) => one.check === "TOO_MUCH_UNKNOWN")).toMatchObject({ passing: false, names: ["CHANNEL"], count: 60, share: 0.2 });
  });
});

describe("views a visit nobody coming back explains (18 December 2026)", () => {
  test("a filter or a contents link loading the page again counts", () => {
    // A shop's category page: 917 visits, 4,437 views, 3,196 of them straight from itself.
    expect(countedAgainAVisit(917, { itself: 3196, door: 127 }, 180)).toBeCloseTo(3.49, 2);
  });

  test("a tag that fires twice counts, by the visits that started there or, with none known, those that saw it", () => {
    expect(countedAgainAVisit(238, { itself: 20, door: 303 }, 180)).toBeCloseTo(0.6, 2);
    expect(countedAgainAVisit(122, { itself: 0, door: 222 }, null)).toBeCloseTo(0.82, 2);
  });

  test("people coming back between products don't", () => {
    // 1.6 views a visit, but 1,504 came from other pages of the website.
    expect(countedAgainAVisit(1780, { itself: 640, door: 279 }, 346)).toBeLessThan(AGAIN_A_VISIT);
    expect(countedAgainAVisit(0, { itself: 0, door: 0 }, 0)).toBe(0);
  });
});
