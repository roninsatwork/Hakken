import { cleanup, fireEvent, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { figureAbout } from "@/src/test/figureAbout";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useScreenDay } from "@/src/test/realTime";
import { useAction, useMutation, useQuery } from "convex/react";

import { convexPath } from "@/src/test/siteViewFixtures";
import { STATUS, statusWith } from "@/src/test/googleAnalyticsFixtures";
import { readFixture } from "@/src/test/readFixture";
import type { CampaignPage } from "@/convex/utils/sees/eyeData/googleAnalyticsCampaignPage";
import type { PageSource } from "@/convex/utils/sees/eyeData/googleAnalyticsPageSource";
import AnalyticsCampaignPage from "./[siteId]/campaigns/campaign/page";
import AnalyticsPageSourceScreen from "./[siteId]/all-pages/page/source/page";

/**
 * The pages a row opens, built on 18 December 2026: one campaign's, and one source of a page's visits. Each box and each menu is held
 * to the figures it should bring, on a shop's saved November. The charts are stood in for, so a test can read what they're handed.
 */

const nav = vi.hoisted(() => ({ pathname: "", search: "", push: vi.fn(), replace: vi.fn() }));
vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: nav.replace, push: nav.push, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));
vi.mock("@/src/ui/components/layout/Header", () => ({ default: () => null }));
vi.mock("@/src/ui/components/screens/DaysChart", async (real) => {
  const { ExplorerToolbar } = await import("@/src/ui/components/screens/ChartExplorer");
  return { ...(await real<object>()), DaysChart: ({ title, lines, controls, empty }: { title: string; lines: unknown; controls: never[]; empty: string }) => <section aria-label="the day chart" data-empty={empty} data-lines={JSON.stringify(lines)}><h3>{title}</h3><ExplorerToolbar controls={controls} /></section> };
});
vi.mock("@/src/ui/components/screens/BarsCard", async () => {
  const { ExplorerToolbar } = await import("@/src/ui/components/screens/ChartExplorer");
  type Bars = { title: string; hint: string; rows: Array<Record<string, unknown>>; series: Array<{ key: string }>; controls: never[]; labels: (value: number) => string; highlight?: { rows: (row: Record<string, unknown>) => boolean }; csv: () => string };
  return {
    BarsCard: ({ title, hint, rows, series, controls, labels, highlight, csv }: Bars) => (
      <section aria-label="the bars" data-csv={csv()}>
        <h3>{title}</h3><p>{hint}</p><ExplorerToolbar controls={controls} />
        <ul>{rows.map((row) => <li key={String(row.label)} data-picked={highlight?.rows(row) ?? false}>{[row.label, ...series.map((one) => (typeof row[one.key] === "number" ? labels(row[one.key] as number) : "–"))].join(" | ")}</li>)}</ul>
      </section>
    ),
  };
});

const CAMPAIGN = readFixture<Record<string, NonNullable<CampaignPage>>>("moreHandlesCampaignPage").lastMonth;
const SOURCES = readFixture<Record<string, PageSource[]>>("moreHandlesHomeSources").lastMonth;
const ZOMBIES = "Performance Max > Zombies\u001fgoogle / cpc";
const PAID = "Paid Search\u001fGoogle";
const point = (day: string, visits: number) => ({ day, visits, engaged: 1, conversions: 2, bought: 3 });
const CHART = { live: false, points: [point("2026-11-01", 80), point("2026-11-02", 90)], before: { drawn: true, shift: 31, points: [point("2026-10-01", 120), point("2026-10-02", 100)] } };

let asked: Array<{ path: string; args: Record<string, unknown> }> = [];
function answer(reads: Record<string, unknown>) {
  asked = [];
  vi.mocked(useQuery).mockImplementation(((reference: unknown, args: unknown) => {
    if (args === "skip") return undefined;
    const path = convexPath(reference);
    asked.push({ path, args: args as Record<string, unknown> });
    const name = Object.keys(reads).find((one) => path.endsWith(one));
    return name ? reads[name] : path.endsWith("googleAnalyticsStatus") ? statusWith({ shop: true }) : undefined;
  }) as never);
}
const bars = () => screen.getByLabelText("the bars");
const barsDrawn = () => within(bars()).getAllByRole("listitem").map((one) => one.textContent);
const box = (label: string) => screen.getByText(label, { selector: "[data-part='figure'] *" }).closest("[data-part='figure']") as HTMLElement;

beforeEach(() => {
  useScreenDay("2026-12-11");
  nav.push.mockReset();
  nav.replace.mockReset();
  vi.mocked(useQuery).mockReset();
  vi.mocked(useMutation).mockImplementation((() => vi.fn()) as never);
  vi.mocked(useAction).mockImplementation((() => vi.fn(() => new Promise(() => undefined))) as never);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("one campaign's own page", () => {
  const open = (reads: Record<string, unknown> = {}, search = "") => {
    nav.pathname = "/app/analytics/site_1/campaigns/campaign";
    nav.search = new URLSearchParams({ period: "lastMonth", key: ZOMBIES, from: "campaigns?period=lastMonth&sort=bought", ...Object.fromEntries(new URLSearchParams(search)) }).toString();
    answer({ analyticsCampaignPage: CAMPAIGN, analyticsCampaignChart: CHART, ...reads });
    return render(<AnalyticsCampaignPage />);
  };

  it("holds the campaign's own figures, each against the dates before, and goes back to Campaigns as it was", () => {
    open();
    screen.getByRole("heading", { name: "Performance Max > Zombies" });
    screen.getByText("Google Ads");
    expect(box("Visits").textContent).toContain("2,013");
    expect(box("Visits").textContent).toContain("50.9% fewer");
    expect(figureAbout("Visits")).toContain("16.6% of all your campaign visits.");
    expect(box("Left at once").textContent).toContain("37.9%");
    expect(box("Bought").textContent).toContain("87");
    expect(box("Conversions").textContent).toContain("1,767");
    expect(screen.getByRole("link", { name: /Campaigns/ })).toHaveAttribute("href", "/app/analytics/site_1/campaigns?period=lastMonth&sort=bought");
    // Both reads ask for this campaign alone.
    for (const name of ["analyticsCampaignPage", "analyticsCampaignChart"]) expect(asked.filter((one) => one.path.endsWith(name)).every((one) => one.args.campaign === ZOMBIES), name).toBe(true);
  });

  it("charts its days against the dates before, and says it's this campaign's", () => {
    open();
    within(screen.getByLabelText("the day chart")).getByText("Visits from this campaign each day");
    const lines = JSON.parse(screen.getByLabelText("the day chart").getAttribute("data-lines")!) as Array<{ points: Array<{ value: number }> }>;
    expect(lines.map((line) => line.points.map((one) => one.value))).toEqual([[80, 90], [120, 100]]);
  });

  it("with nothing bought, the chart never says nobody came", () => {
    const { unmount } = open();
    expect(screen.getByLabelText("the day chart")).toHaveAttribute("data-empty", "No visits came from this campaign in these dates.");
    unmount();
    open({}, "show=bought");
    expect(screen.getByLabelText("the day chart")).toHaveAttribute("data-empty", "Nothing to show in these dates.");
  });

  it("what people did: the times beside the dates before, those for every 100 visits, or the share of visits that did it", () => {
    const { unmount } = open();
    expect(barsDrawn()[0]).toBe("Added to basket | 1,154 | 2,372");
    unmount();
    const per100 = open({}, "did=per100");
    expect(barsDrawn()[0]).toBe("Added to basket | 57.3 | 57.9");
    per100.unmount();
    // The visits that did it aren't held for the dates before, so there's nothing to compare the share with.
    open({}, "did=rate");
    expect(barsDrawn()[0]).toMatch(/^Added to basket \| \d+\.\d%$/);
    expect(within(bars()).queryByLabelText("Compare with")).toBeNull();
  });

  it("No comparison leaves the dates before out of the bars", () => {
    open();
    fireEvent.change(within(bars()).getByLabelText("Compare with"), { target: { value: "none" } });
    expect(barsDrawn()[0]).toBe("Added to basket | 1,154");
  });

  it("a website that sells nothing has its events, and those for every 100 visits, never Bought", () => {
    open({ googleAnalyticsStatus: STATUS, analyticsOverview: { now: { purchases: 0 }, before: { purchases: 0 } } });
    expect(box("Events").textContent).toContain("1,767");
    expect(box("Per 100 visits").textContent).toContain("87.8");
    expect(screen.queryByText("Conversions", { selector: "[data-part='figure'] *" })).toBeNull();
  });

  it("says so when the campaign had no visits in these dates, and draws nothing", () => {
    open({ analyticsCampaignPage: { ...CAMPAIGN, figures: null, did: [] } });
    screen.getByText("No visits came from this campaign in these dates.");
    expect(screen.queryByLabelText("the bars")).toBeNull();
  });

  it("a device whose list isn't built yet says these are every device's", () => {
    open({ analyticsCampaignPage: { ...CAMPAIGN, live: true } }, "device=mobile");
    screen.getByText(/mobile/i, { selector: "[data-part='notice'] *" });
    expect(box("Visits").textContent).toContain("2,013");
  });
});

describe("one source of a page's visits", () => {
  const open = (key = PAID, search = "", reads: Record<string, unknown> = {}) => {
    nav.pathname = "/app/analytics/site_1/all-pages/page/source";
    nav.search = new URLSearchParams({ period: "lastMonth", key: "~0", source: key, from: "all-pages/page?key=~0&period=lastMonth", ...Object.fromEntries(new URLSearchParams(search)) }).toString();
    answer({ analyticsPage: { address: "https://www.acme-shop.test/", points: [], row: { views: 9 } }, analyticsPageStory: { story: { live: false, sources: SOURCES }, seen: { says: [], steps: [] } }, ...reads });
    return render(<AnalyticsPageSourceScreen />);
  };

  it("holds the source's row from the page's table, and says what the page's other sources had", () => {
    open();
    screen.getByRole("heading", { name: "Google" });
    screen.getByText("These visits started on / and came from this source.");
    expect(box("Visits").textContent).toContain("756");
    expect(box("Pages seen").textContent).toContain("11.4");
    expect(box("Time spent").textContent).toContain("3m 54s");
    expect(box("Conversions").textContent).toContain("1,262");
    expect(figureAbout("Visits")).toContain("22.5% of all the visits that started on this page.");
    expect(figureAbout("Pages seen")).toMatch(/It was 7\.\d for this page's other sources\./);
  });

  it("its bars hold the two figures that came off the page's table, this source picked out", () => {
    const { unmount } = open();
    expect(barsDrawn().slice(0, 2)).toEqual(["Typed in or a bookmark | 1,326", "Google, Paid Search | 756"]);
    expect(within(bars()).getAllByRole("listitem").map((one) => one.getAttribute("data-picked")).filter((one) => one === "true")).toHaveLength(1);
    expect(within(within(bars()).getByLabelText("Show")).getAllByRole("option").map((option) => option.textContent)).toEqual(["Visits", "Pages seen", "Time spent", "Read any page", "Came back", "Conversions"]);
    unmount();
    open(PAID, "show=back");
    expect(barsDrawn()[1]).toBe("Google, Paid Search | 30.7%");
    within(bars()).getByText(/Visits from people who had been before/);
  });

  it("a source that sent nobody in these dates says so", () => {
    open("Email\u001fnobody");
    screen.getByText("This source sent no visits to this page in these dates.");
    expect(screen.queryByLabelText("the bars")).toBeNull();
  });
});
