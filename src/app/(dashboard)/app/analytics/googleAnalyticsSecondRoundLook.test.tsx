import { cleanup, fireEvent, renderWithProviders as render, screen, waitFor, within } from "@/src/test/renderWithProviders";
import { figureAbout } from "@/src/test/figureAbout";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useScreenDay } from "@/src/test/realTime";
import { useAction, useMutation, useQuery } from "convex/react";

import { answerQueries } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import { ROW, STATUS, list, statusWith } from "@/src/test/googleAnalyticsFixtures";
import { eventSees } from "@/convex/utils/sees/analyticsEvents";
import { campaignsSees } from "@/convex/utils/sees/analyticsCampaigns";
import { visitorsSees } from "@/convex/utils/sees/analyticsVisitors";
import { productsSees } from "@/convex/utils/sees/analyticsProducts";
import { liveSees } from "@/convex/utils/sees/analyticsLive";
import AnalyticsEventScreen from "./[siteId]/events/event/page";
import AnalyticsCampaignsPage from "./[siteId]/campaigns/page";
import AnalyticsVisitsPage from "./[siteId]/visits/page";
import AnalyticsVisitorGroupPage from "./[siteId]/visits/group/page";
import AnalyticsProductsPage from "./[siteId]/products/page";
import AnalyticsPageScreen from "./[siteId]/all-pages/page/page";
import AnalyticsLivePage from "./[siteId]/live/page";
import { AnalyticsFilters } from "./_components/AnalyticsFilters";
import { findSaid, openHakkenSees } from "@/src/test/openHakkenSees";

/**
 * The second round's screens hold to the looks drawn and agreed on
 * 2026-10-11 (docs/plans/active/google-analytics-plan.md §18.2; a picture of
 * each in docs/plans/assets/google-analytics/round-2/): Live, Campaigns,
 * a page's own screen, Events and an event's own screen, Visits and
 * Products. Each screen, rendered with sample figures in English, reads as
 * the outline saved in docs/plans/assets/google-analytics/look/, as the first
 * round's do (`googleAnalyticsLook.test.tsx`).
 */

const nav = vi.hoisted(() => ({ pathname: "/app/analytics/site_1", search: "", push: vi.fn() }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: vi.fn(), push: nav.push, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));
vi.mock("@/src/ui/components/layout/Header", () => ({ default: () => null }));

const PLAN = "google-analytics";

function answer(queries: Record<string, unknown>, action: () => Promise<unknown> = () => new Promise(() => undefined)) {
  vi.mocked(useQuery).mockImplementation(answerQueries(queries));
  vi.mocked(useMutation).mockImplementation((() => vi.fn()) as never);
  vi.mocked(useAction).mockImplementation((() => vi.fn(action)) as never);
}

function at(path: string, search = "") {
  nav.pathname = path;
  nav.search = search;
}

const DAYS = ["2026-10-06", "2026-10-07", "2026-10-08"];

beforeEach(() => {
  // A fixed day, the one after the fixtures' newest: the screens' calendar periods count from today (AGENTS.md, "A test whose rows carry fixed days runs on a fixed day").
  useScreenDay("2026-10-09");
  vi.mocked(useQuery).mockReset();
  vi.mocked(useMutation).mockReset();
  vi.mocked(useAction).mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Google Analytics' second-round looks", () => {
  it("14 · Live", async () => {
    at("/app/analytics/site_1/live");
    const page = { name: "AI Agency | Agent Automation Company", people: 3, views: 9, times: 0, address: "/ai-agency/" };
    const live = {
      ok: true, askedAt: Date.parse("2026-10-11T10:42:06Z"), now: 4, people: 11, views: 27,
      conversions: { count: 1, eventName: "form_submission", minutesAgo: 12 },
      minutes: Array.from({ length: 30 }, (_, at) => at % 5),
      places: [{ name: "London", people: 5, views: 0, times: 0 }, { name: "Guildford", people: 2, views: 0, times: 0 }],
      countries: [{ name: "GB", people: 9, views: 0, times: 0 }, { name: "DE", people: 2, views: 0, times: 0 }],
      rows: [page],
      pages: [page],
      busiestPage: page,
      kinds: [{ kind: "services", name: "Services", views: 27, pages: 1 }],
      sorted: true,
      seen: liveSees({ now: 4, people: 11, topPage: { title: "AI Agency | Agent Automation Company", address: "/ai-agency/", people: 3 }, conversion: { eventName: "form_submission", minutesAgo: 12 } }),
    };
    const usual = { from: "2026-09-01", to: "2026-09-30", people: 9, visits: 10, views: 30, conversions: 2, peopleThisTime: null, viewsThisTime: null, conversionsThisTime: 3, dayOfWeek: 0, hour: 11, everyDevice: false, pages: [], devices: [] };
    answer({ "googleAnalyticsConnect:googleAnalyticsStatus": STATUS, "googleAnalyticsLiveUsual:analyticsLiveUsual": usual }, async () => live);
    const { container } = render(<AnalyticsLivePage />);
    // The page by its address in the table and the busiest page's box, its title on hover (16 December 2026).
    await screen.findAllByText("/ai-agency/");
    await openHakkenSees();
    await findSaid(/4 people are on the website now/);
    // Every country counts: no country named on the figures (Anthony, 2026-10-13).
    await screen.findByText("In the last 5 minutes.");
    await expectApprovedLook(container, PLAN, "Live", "Google Analytics → Live");
  });

  it("14 · Live offers no country: it counts every country, as Google's own Realtime does", () => {
    answer({});
    at("/app/analytics/site_1/live");
    const { unmount } = render(<AnalyticsFilters />);
    expect(screen.queryByLabelText("Country")).toBeNull();
    unmount();
    at("/app/analytics/site_1");
    render(<AnalyticsFilters />);
    expect(screen.getByLabelText("Country")).toBeTruthy();
  });

  it("17 · Campaigns", async () => {
    at("/app/analytics/site_1/campaigns");
    const campaign = { ...ROW, key: "ai-agents-launch\u001flinkedin.com / social", label: "ai-agents-launch", source: "linkedin.com / social", visits: 7, conversions: 0, value: 0, people: 6, newPeople: 5, bounceRate: 0.4, pagesPerVisit: 2, lengthPerVisit: 90 };
    answer({
      "googleAnalyticsConnect:googleAnalyticsStatus": STATUS,
      "googleAnalyticsReads:analyticsListPage": {
        ...list([campaign], { seen: campaignsSees([campaign], 792) }), untagged: 792, cameFromChoices: [{ cameFrom: "linkedin.com", visits: 7 }],
        campaignTotals: { visits: 7, visitsBefore: 5, engaged: 4, engagedBefore: 3, bought: 0, boughtBefore: 0, conversions: 0, conversionsBefore: 0 },
      },
      "googleAnalyticsChartReads:analyticsCampaignChart": { live: false, points: DAYS.map((day) => ({ day, visits: 1, engaged: 1, conversions: 0, bought: 0 })), before: null },
      "googleAnalyticsCampaignReads:analyticsCampaignActions": { live: false, events: ["form_submit"], rows: [{ key: campaign.key, label: campaign.label, cameFrom: "linkedin.com", visits: 7, times: [1], visitsDid: [1] }] },
      "googleAnalyticsReads:analyticsOverview": { now: { visits: 799, purchases: 0, conversions: 12, views: 900, engaged: 400, people: 700, value: 0 }, before: { visits: 700, purchases: 0, conversions: 10, views: 800, engaged: 380, people: 600, value: 0 }, changedMost: [] },
    });
    const { container } = render(<AnalyticsCampaignsPage />);
    await screen.findAllByText("ai-agents-launch");
    await openHakkenSees();
    await findSaid(/Only 7 of the 799 visits came from a link you tagged/);
    await expectApprovedLook(container, "campaigns-new-page", "New", "Google Analytics → Campaigns");
  });

  /** A page's own screen's figures, as `analyticsPage`, `analyticsPageChannelExplorer` and `analyticsPageBoxes` answer. */
  function pageScreenAnswers(boxes: unknown) {
    const who = (rows: Array<{ key: string; readers: number; share: number; websiteShare: number; conversions: number }>, conversionsPlaced = 0) => ({ rows, readersPlaced: 38, readers: 457, conversionsPlaced, conversions: 1 });
    const story = {
      live: false, thresholded: true,
      started: { visits: 593, visitsBefore: 480, websiteVisits: 4494, conversions: 1, value: 2000, visitsPerConversion: 593, websiteVisitsPerConversion: 27, countedPages: 3.5, websiteCountedPages: 5.2, fewVisits: false },
      differentPages: 1.2, viewsPerVisit: 3.4, read: 0.18, groupRead: 0.31, group: "Content hub",
      sources: [
        { key: "g", channel: "Organic Search", source: "Google", name: "Google", visits: 452, pages: 1.1, time: 38, read: 0.14, back: 0.05, conversions: 0, value: 0, fewVisits: false },
        { key: "d", channel: "Direct", source: "(direct)", name: null, visits: 70, pages: 2.4, time: 112, read: 0.41, back: 0.38, conversions: 3, value: 2000, fewVisits: true },
      ],
      next: [
        { kind: "again" as const, key: null, address: "", views: 1262, share: 0.62 },
        { kind: "left" as const, key: null, address: "", views: 641, share: 0.32 },
      ],
      returning: { first: 444, back: 110, unknown: 39, websiteBack: 0.244 },
      devices: [{ device: "mobile", share: 0.56, websiteShare: 0.3 }, { device: "desktop", share: 0.41, websiteShare: 0.68 }],
      countries: [{ code: "GB", people: 457 }, { code: "US", people: 298 }],
      ages: who([{ key: "45-54", readers: 26, share: 0.68, websiteShare: 0.42, conversions: 2 }, { key: "25-34", readers: 12, share: 0.32, websiteShare: 0.26, conversions: 0 }], 2),
      genders: who([{ key: "female", readers: 18, share: 0.46, websiteShare: 0.38, conversions: 0 }, { key: "male", readers: 21, share: 0.54, websiteShare: 0.62, conversions: 0 }]),
      weekdays: ["1", "2", "3", "4", "5", "6", "0"].map((day, at) => ({ day, views: 100 + at * 10 })),
      clicks: [{ kind: "click" as const, url: "https://en.wikipedia.org/wiki/Brand", clicks: 14 }],
      league: [],
    };
    return {
      "googleAnalyticsConnect:googleAnalyticsStatus": STATUS,
      "googleAnalyticsPageChannels:analyticsPageChannelExplorer": {
        heldFrom: "2024-10-01", everyDevice: false, events: ["generate_lead"], channels: ["Organic Search", "Direct"], from: "2026-09-09", to: "2026-10-08",
        now: DAYS.map((day, at) => ({ day, lastDay: day, rows: [{ channel: "Organic Search", visits: 20, counts: [at === 1 ? 1 : 0] }, { channel: "Direct", visits: 5, counts: [0] }] })),
        before: DAYS.map((day) => ({ day, lastDay: day, rows: [{ channel: "Organic Search", visits: 18, counts: [1] }] })),
        year: [],
      },
      "googleAnalyticsPageBoxes:analyticsPageBoxes": boxes,
      "googleAnalyticsPageReads:analyticsPage": {
        address: "https://www.acme-shop.test/ai-agency/", title: "AI Agency | Agent Automation Company", path: "/ai-agency/", group: "Service",
        row: { ...ROW, views: 300, people: 241, newPeople: 200, bounceRate: 0.3, pagesPerVisit: 2.1, lengthPerVisit: 95 }, viewsBefore: 320, live: false,
        points: DAYS.map((day, at) => ({ day, visits: 9, engaged: 5, views: 12, conversions: at === 0 ? 1 : 0, value: 0, seconds: 9 * 75 })),
        before: [{ kind: "site" as const, key: "google.com", label: "Google", hosts: ["google.com"], views: 118, share: 0.35 }],
      },
      "googleAnalyticsPageReads:analyticsPageStory": { story, seen: { says: [], steps: [] } },
      // More visits started here than it has views, so the screen asks for the address's other spelling: there is none.
      "googleAnalyticsPageReads:analyticsPageKey": null,
    };
  }

  it("21 · a page's own screen, redone (page-screen-redo-plan-2026-11-03.md, approved 2026-11-03)", async () => {
    at("/app/analytics/site_1/all-pages/page", "key=~0");
    answer(pageScreenAnswers({ product: null, sale: { eventName: "generate_lead", shop: false, visits: 12, startedVisits: 593, websiteVisits: 4494, websiteEventVisits: 90 } }));
    const { container } = render(<AnalyticsPageScreen />);
    // Its address as the title, at the smaller size, "Open the page" on its own line, and no line of words under it.
    const title = await screen.findByRole("heading", { level: 1, name: /\/ai-agency\// });
    expect(title.className).toContain("text-xl");
    screen.getByRole("link", { name: /Open the page/ });
    expect(screen.queryByText(/Every figure here is for views of this page/)).toBeNull();
    // Four boxes on any other page, never money, people or time (Anthony, 2026-11-03: "we should only have 4 max").
    const boxes = [...container.querySelectorAll("[data-part='figure'] [data-part-title]")].map((label) => label.textContent);
    expect(boxes).toEqual(["Views", "Entrances", "Converted", "Read to end"]);
    // What each number means is in its box's (i) (docs/design-system/components/Figure).
    await waitFor(() => expect(figureAbout("Converted")).toContain("2.0% of them. Whole website: 2.0%."));
    expect(figureAbout("Read to end")).toContain("Similar pages: 31.0%");
    expect(screen.queryByText(/£/)).toBeNull();
    expect(screen.queryByText("Google held back some small groups in these figures to protect people's privacy.")).toBeNull();
    // Visitors each day, opening on Visits (Anthony, 2026-11-03: "can we default this to visits please").
    const cardOf = (title: string) => screen.getByText(title).closest("[data-part='chart-card']")!.parentElement as HTMLElement;
    const explorer = within(cardOf("Visitors each day"));
    expect((explorer.getByRole("combobox", { name: "Show" }) as HTMLSelectElement).value).toBe("visits");
    explorer.getByText("Visits that started on this page, and the conversions that came from them. One line for each channel.");
    // The same dates last year on every chart with a comparison (Anthony, 15 December 2026), named by its dates when the
    // answer gives them; this one's doesn't.
    expect(within(explorer.getByRole("combobox", { name: "Compare with" })).getAllByRole("option").map((option) => option.textContent)).toEqual(["No comparison", "6–8 Oct", "The same dates last year"]);
    // The websites that sent visitors, opening on Source; Channel is the line chart's above.
    const visitors = within(cardOf("Websites that sent visitors"));
    expect(within(visitors.getByRole("combobox", { name: "By" })).getAllByRole("option").map((option) => option.textContent)).toEqual(["Source", "New or returning", "Page before", "Page next"]);
    // Who looks at this page: one chart in place of four, approved by Anthony on 3 November.
    const who = within(cardOf("Who looks at this page, by device"));
    who.getByText(/Which devices people looked at this page on\./);
    fireEvent.change(who.getByRole("combobox", { name: "By" }), { target: { value: "age" } });
    within(cardOf("Who looks at this page, by age")).getByText(/Google only knows the age of 38 of the 457 people\. All 2 conversions it knows about came from people aged 45–54\./);
    fireEvent.change(within(cardOf("Who looks at this page, by age")).getByRole("combobox", { name: "By" }), { target: { value: "country" } });
    expect(within(cardOf("Who looks at this page, by country")).queryByRole("combobox", { name: "Compare with" })).toBeNull();
    screen.getByText("Busiest days of the week");
    screen.getByText("Where visitors came from");
    // Gone, at Anthony's word: the squares, the page before and the links clicked.
    const titles = [...document.querySelectorAll("[data-part-title]")].map((one) => one.textContent);
    for (const gone of ["Conversions by channel", "Conversions by channel, device or country", "Where visitors were just before", "What its readers clicked", "Phone or computer", "Their age", "Their gender", "When they read"]) {
      expect(titles).not.toContain(gone);
    }
    await expectApprovedLook(container, "page-screen-redo", "Page", "Google Analytics → a page's own screen, redone");
  });

  // Time on page and Conversions per 100 visits came off All pages' table (Seven tables made lean, 17 December 2026), so
  // the page's Views each day takes a Show menu for them, worked out from the same days.
  it("21 · a page's Views each day shows its Time on page or Conversions per 100 visits", async () => {
    at("/app/analytics/site_1/all-pages/page", "key=~0&show=time");
    answer(pageScreenAnswers({ product: null, sale: { eventName: "generate_lead", shop: false, visits: 12, startedVisits: 593, websiteVisits: 4494, websiteEventVisits: 90 } }));
    render(<AnalyticsPageScreen />);
    const card = (await screen.findByText("Time on page each day")).closest("[data-part='chart-card']")!.parentElement as HTMLElement;
    expect(within(card).getByRole("combobox", { name: "Show" })).toHaveValue("time");
    expect(within(within(card).getByRole("combobox", { name: "Show" })).getAllByRole("option").map((option) => option.textContent)).toEqual(["Views", "Time on page", "Conversions per 100 visits"]);
    within(card).getByText(/Time spent on this page in a visit, each day/);

    cleanup();
    at("/app/analytics/site_1/all-pages/page", "key=~0&show=per100");
    answer(pageScreenAnswers({ product: null, sale: { eventName: "generate_lead", shop: false, visits: 12, startedVisits: 593, websiteVisits: 4494, websiteEventVisits: 90 } }));
    render(<AnalyticsPageScreen />);
    await screen.findByText("Conversions per 100 visits each day");
  });

  it("21 · a product's own page: its items added and bought, the box the eye lands on first", async () => {
    at("/app/analytics/site_1/all-pages/page", "key=~0");
    answer(pageScreenAnswers({
      product: { products: 3, itemsAdded: 400, itemsBought: 100, itemsAddedBefore: 380, itemsBoughtBefore: 90, websiteItemsBought: 700 },
      sale: { eventName: "purchase", shop: true, visits: 12, startedVisits: 593, websiteVisits: 4494, websiteEventVisits: 90 },
    }));
    const { container } = render(<AnalyticsPageScreen />);
    await waitFor(() => expect(figureAbout("Added to basket")).toBe("1 in 4 were bought. All 3 sizes and finishes."));
    const boxes = [...container.querySelectorAll("[data-part='figure'] [data-part-title]")].map((label) => label.textContent);
    expect(boxes).toEqual(["Views", "Added to basket", "Bought", "Entrances"]);
    expect(figureAbout("Bought")).toBe("About 1 in 7 of everything you sold.");
  });

  it("23 · an event's own screen", async () => {
    at("/app/analytics/site_1/events/event", "key=click");
    const about = [{ key: "https://www.linkedin.com/company/ronins", label: "linkedin.com/company/ronins", times: 18, people: 14, change: 0.125 }];
    answer({
      "googleAnalyticsConnect:googleAnalyticsStatus": STATUS,
      "googleAnalyticsEventReads:analyticsEvent": {
        eventName: "click", kind: "measured", counted: false, detail: "linkUrl",
        figures: { times: 64, timesBefore: 73, people: 41, peopleShare: 0.061, visits: 52, visitsShare: 0.064 },
        points: DAYS.map((day) => ({ day, times: 2 })), live: false, about, pages: [], counting: true, after: { did: 41, converted: 0 },
        seen: eventSees({ eventName: "click", detail: "linkUrl", times: 64, timesBefore: 73, people: 41, pageViews: 2431, about, after: { did: 41, converted: 0 } }),
      },
    });
    const { container } = render(<AnalyticsEventScreen />);
    await screen.findAllByText("linkedin.com/company/ronins");
    await screen.findByText("of the 41 people who did it");
    await expectApprovedLook(container, PLAN, "AnEvent", "Google Analytics → an event's own screen");
  });

  // Visits (was Visitors), drawn and approved 2026-11-03 (visits-redo-plan-2026-11-03.md, board 2 of
  // docs/plans/assets/visits-redo/): every figure in visits, the line to compare, what people looked at, who visits.
  it("15 · Visits", async () => {
    at("/app/analytics/site_1/visits");
    const group = { ...ROW, key: "new", label: "new", visits: 700, people: 589, newPeople: 589, bounceRate: 0.48, pagesPerVisit: 2, lengthPerVisit: 90, conversions: 7, landsMost: { kind: "svc", name: "Services", share: 0.42 } };
    const facts = { visits: 808, newVisits: 700, engaged: 418, browsers: [{ label: "Chrome", visits: 498, engaged: 261 }], signals: "off" as const, thresholded: false };
    answer({
      "googleAnalyticsConnect:googleAnalyticsStatus": STATUS,
      "googleAnalyticsVisitorReads:analyticsVisitors": {
        preparing: false, missing: [], span: { from: "2026-10-01", to: "2026-10-31" }, spanBefore: { from: "2026-09-01", to: "2026-09-30" },
        figures: { visits: 808, visitsBefore: 744, newVisits: 700, newVisitsBefore: 650, returningVisits: 108, returningVisitsBefore: 94, people: 671, peopleBefore: 615 },
        signals: "off", thresholded: false, seen: visitorsSees(facts),
      },
      "googleAnalyticsVisitorReads:analyticsVisitorDays": {
        points: DAYS.map((day) => ({ day, new: 20, returning: 3 })),
        pointsBefore: DAYS.map((day) => ({ day: day.replace("-10-", "-09-"), new: 18, returning: 4 })),
      },
      "googleAnalyticsVisitorReads:analyticsVisitorBars": {
        waiting: false, thresholded: false,
        rows: [{ key: "new", visits: 700, visitsBefore: 650 }, { key: "returning", visits: 108, visitsBefore: 94 }],
      },
      "googleAnalyticsPageKindViews:analyticsPageKindViews": {
        waiting: false, sorted: true, views: 2400, unplaced: 0,
        kinds: [{ kind: "svc", name: "Services", views: 1500, pages: 12 }, { kind: "NOT_SORTED", name: null, views: 880, pages: 40 }, { kind: "blog", name: "Blog", views: 20, pages: 3 }],
      },
      "googleAnalyticsReads:analyticsListPage": list([group]),
    });
    const { container } = render(<AnalyticsVisitsPage />);
    await screen.findByText("New and returning visits by day");
    await screen.findByText("What people looked at, by classification");
    await screen.findByText("New and returning visits");
    // Each box against September by its name (the plan's question 3: on this page only), said in its (i).
    await waitFor(() => expect(document.querySelector("[data-figure-about]")?.textContent).toContain("Compared with September."));
    // The page group too small to label is named under the treemap (question 4).
    screen.getByText(/Also: Blog 20 views/);
    // Never people as a box, and no squares.
    for (const gone of ["People", "New visitors", "Returning visitors", "Where each kind of visitor lands, by page classification"]) {
      expect(screen.queryByText(gone, { selector: "[data-part-title]" })).toBeNull();
    }
    await screen.findByText(/Google signals is switched on/);
    await expectApprovedLook(container, "visits-redo", "Visits", "Google Analytics → Visits");
    // Each group opens its own page, keeping the dates, device and country (Seven tables made lean, 17 December 2026).
    fireEvent.click(within(screen.getByRole("table")).getByText("New"));
    expect(nav.push).toHaveBeenCalledWith(expect.stringMatching(/^\/app\/analytics\/site_1\/visits\/group\?(.*&)?view=visitorType&key=new/));
  });

  // One website's computers in December: 24 visits and nobody's age, where the chart said there were no visits (18 December 2026).
  // Google can also send every visit as "unknown", and a device can have no visits at all: each says its own thing, once.
  it.each([
    { name: "Google sends nobody", visits: 24, rows: [], says: "Google didn't give an age for anyone in these dates.", times: 2 },
    { name: "Google sends only unknown", visits: 24, rows: [{ key: "unknown", visits: 24, visitsBefore: 47 }], says: "Google didn't give an age for anyone in these dates.", times: 2 },
    { name: "there were no visits", visits: 0, rows: [], says: "No visits in these dates.", times: 2 },
  ])("15 · Visits by age, when $name", async ({ visits, rows, says, times }) => {
    at("/app/analytics/site_1/visits", "view=age&device=desktop");
    answer({
      "googleAnalyticsConnect:googleAnalyticsStatus": STATUS,
      "googleAnalyticsVisitorReads:analyticsVisitors": {
        preparing: false, missing: [], span: { from: "2026-10-01", to: "2026-10-31" }, spanBefore: { from: "2026-09-01", to: "2026-09-30" },
        figures: { visits, visitsBefore: 47, newVisits: 0, newVisitsBefore: 0, returningVisits: 0, returningVisitsBefore: 0, people: visits, peopleBefore: 47 },
        signals: null, thresholded: false, seen: { says: [], steps: [] },
      },
      "googleAnalyticsVisitorReads:analyticsVisitorBars": { waiting: false, thresholded: false, rows },
      "googleAnalyticsReads:analyticsListPage": list([]),
    });
    render(<AnalyticsVisitsPage />);
    // The chart and the table under it.
    await waitFor(() => expect(screen.getAllByText(says).length).toBeGreaterThanOrEqual(times));
    expect(screen.queryByText(/Google only knows the age/)).toBeNull();
    if (visits) expect(screen.queryByText("No visits in these dates.", { selector: "td *, td" })).toBeNull();
  });

  // A group's own page (Seven tables made lean, 17 December 2026: board "A group's own page"): the four boxes, read from
  // the same saved list Visits' table reads, narrowed to the group.
  it("15 · a group of visitors' own page", async () => {
    at("/app/analytics/site_1/visits/group", "view=visitorType&key=new");
    const group = { ...ROW, key: "new", label: "new", visits: 63, people: 63, newPeople: 63, engagementRate: 0.556, conversions: 5, conversionRate: 5 / 63, change: 63 / 95 - 1, landsMost: { kind: "brand", name: "Brand", share: 0.415 } };
    answer({
      "googleAnalyticsConnect:googleAnalyticsStatus": STATUS,
      "googleAnalyticsReads:analyticsListPage": list([group, { ...group, key: "newish", label: "newish", visits: 2 }], { spanBefore: { from: "2026-09-01", to: "2026-09-30" } }),
    });
    const { container } = render(<AnalyticsVisitorGroupPage />);
    await screen.findByRole("heading", { level: 1, name: "New" });
    screen.getByText("Visits from people here for the first time.");
    const boxes = [...container.querySelectorAll("[data-part='figure'] [data-part-title]")].map((label) => label.textContent);
    // Each box opens its detail but Engaged, a share of the same visits (nothing hidden).
    expect(boxes).toEqual(["Visits →", "Engaged", "Conversions →", "Lands most on →"]);
    const opens = [...container.querySelectorAll("a[data-part='figure']")].map((link) => link.getAttribute("href") ?? "");
    expect(opens[0]).toContain("/app/analytics/site_1/visits?");
    expect(opens[0]).toContain("q=new");
    expect(opens[1]).toContain("/app/analytics/site_1/conversions");
    expect(opens[2]).toContain("classification=brand");
    screen.getByText("63");
    screen.getByText("▼ 33.7% fewer");
    screen.getByText("55.6%");
    screen.getByText("Brand");
    // What came off the table is in each box's (i): the people, the conversion rate and the share.
    expect(screen.getByRole("button", { name: "About Visits" })).toHaveAccessibleDescription("63 people made these visits. Compared with September.");
    expect(screen.getByRole("button", { name: "About Conversions" })).toHaveAccessibleDescription("The conversions in these visits. That's 7.9 for every 100 visits.");
    expect(screen.getByRole("button", { name: "About Lands most on" })).toHaveAccessibleDescription("The Classification these visits start on most. Brand had 41.5% of them.");
    // The way back keeps the list it came from.
    expect(screen.getByRole("link", { name: /^Visits$|Back to Visits/ })).toHaveAttribute("href", expect.stringContaining("/app/analytics/site_1/visits?"));
  });

  // Google hides the conversions of small groups by age, gender and interest (ronins.co.uk, 18 December 2026): all 240
  // visits in November said 0, where the website had 7.
  it("15 · an age group whose conversions Google hid says a dash, in the table and on its own page", async () => {
    const group = { ...ROW, key: "25-34", label: "25-34", visits: 63, people: 60, engagementRate: 0.5, conversions: 0, conversionRate: null, conversionsHidden: true, change: null, landsMost: null };
    const known = { ...group, key: "35-44", label: "35-44", visits: 40, conversions: 3, conversionRate: 3 / 40, conversionsHidden: undefined };
    answer({ "googleAnalyticsConnect:googleAnalyticsStatus": STATUS, "googleAnalyticsReads:analyticsListPage": list([group, known]) });
    at("/app/analytics/site_1/visits", "view=age");
    render(<AnalyticsVisitsPage />);
    const table = await screen.findByRole("table");
    const heads = within(table).getAllByRole("columnheader").map((cell) => cell.textContent?.trim());
    const conversions = (name: string) => within(within(table).getByText(name).closest("tr")!).getAllByRole("cell")[heads.indexOf("Conversions")];
    expect(conversions("25-34")).toHaveTextContent("–");
    expect(conversions("35-44")).toHaveTextContent("3");
    screen.getByText(/A dash under Conversions means Google didn't say how many there were/);

    cleanup();
    at("/app/analytics/site_1/visits/group", "view=age&key=25-34");
    render(<AnalyticsVisitorGroupPage />);
    const box = (await screen.findByText(/^Conversions/, { selector: "[data-part-title]" })).closest("[data-part='figure']") as HTMLElement;
    expect(box).toHaveTextContent("–");
    expect(screen.getByRole("button", { name: "About Conversions" })).toHaveAccessibleDescription("Google didn't say how many conversions this group had. It hides small numbers so nobody can be picked out.");
  });

  // A group Google couldn't name reads as one, never "Visits made in Unknown." (the fresh reader, 17 December 2026).
  it("15 · a browser Google couldn't name has its own line", async () => {
    at("/app/analytics/site_1/visits/group", "view=browser&key=(not set)");
    const group = { ...ROW, key: "(not set)", label: "(not set)", visits: 4, people: 4, newPeople: 4, engagementRate: 0.5, conversions: 0, conversionRate: 0, change: null, landsMost: null };
    answer({ "googleAnalyticsConnect:googleAnalyticsStatus": STATUS, "googleAnalyticsReads:analyticsListPage": list([group]) });
    render(<AnalyticsVisitorGroupPage />);
    await screen.findByRole("heading", { level: 1, name: "Unknown" });
    screen.getByText("Visits made in a browser Google couldn't name.");
  });

  it("25 · Products, for a shop", async () => {
    at("/app/analytics/site_1/products");
    // Screen 4 of the canvas "Products page, three ways" (products-screen-4-plan-2026-11-02.md): items, never money.
    const product = { key: "Brass lever handle\u001fHandles", name: "Brass lever handle", category: "Handles", itemsBought: 22, itemsAdded: 88, itemsLeft: 66, itemsBoughtBefore: 18, share: 0.4 };
    const event = (eventName: string, visits: number, visitsBefore: number) => ({ eventName, visits, visitsBefore });
    const journey = { steps: [event("add_to_cart", 412, 398), event("begin_checkout", 201, 205)], sale: event("purchase", 118, 112) };
    answer({
      "googleAnalyticsConnect:googleAnalyticsStatus": statusWith({ shop: true }),
      "googleAnalyticsProductReads:analyticsProducts": {
        shop: true, preparing: false, missing: [],
        events: [event("view_item", 1980, 1870), ...journey.steps, journey.sale],
        choice: { steps: ["add_to_cart", "begin_checkout"], sale: "purchase", saved: false },
        journey,
        neverBought: { count: 3, of: 9, countBefore: 4 },
        categories: ["Handles"],
        seen: productsSees(journey, [product]),
      },
      "googleAnalyticsProductReads:analyticsProductChart": { left: [product], sold: [product], more: [product], less: [], compared: true },
      "googleAnalyticsProductReads:analyticsProductList": { rows: [product], total: 1, page: 1, pages: 1, size: 25, cut: null, live: false, preparing: false },
    });
    const { container } = render(<AnalyticsProductsPage />);
    await screen.findAllByText("Brass lever handle");
    await openHakkenSees();
    await findSaid(/of the 412 visits that added to the basket left without buying/);
    // The baskets left behind, of the visits that added something, in points on the period before; no money anywhere.
    await screen.findByText("Baskets left");
    await screen.findByText(/71.4% of visits that added something didn't buy/);
    expect(container.textContent ?? "").not.toMatch(/£/);
    await expectApprovedLook(container, "products-screen-4", "Products", "Google Analytics → Products");
  });
});
