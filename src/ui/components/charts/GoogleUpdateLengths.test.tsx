import { act, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { useQuery } from "convex/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/messages/en.json";
import type { UpdateChange } from "@/convex/utils/updateChanges";
import { ChartCard } from "@/src/ui/components/screens/ChartCard";
import { ChartUpdatesProvider, countLine, datedHere, daysHere, figureOf, together, updatesKey, type ChartUpdates, type UpdateLine } from "./ChartUpdates";
import { useSeesParts } from "@/src/ui/components/screens/hakkenSeesStore";
import { GOOGLE_UPDATE_LOOK, UpdateLengthCard, daySpot, lineChange, monthSpot, movedMark, placeBands, placeChanges, useGoogleUpdates, type GoogleUpdate } from "./GoogleUpdateMarkers";

/**
 * How long each Google update ran and what the chart's figure did meanwhile, as drawn and agreed on 19 December 2026
 * (google-update-lengths-plan-2026-12-19.md, canvas "Google update lengths"): the grey, the change above it, the card, and the
 * drop-down, which opens on Off.
 */

const { replace, params } = vi.hoisted(() => ({ replace: vi.fn(), params: { now: "" } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }), usePathname: () => "/app", useSearchParams: () => new URLSearchParams(params.now) }));

const update = (startedOn: string, finishedOn: string | null, title = "November 2026 core update"): GoogleUpdate => ({
  _id: `update-${startedOn}` as GoogleUpdate["_id"], title, description: "Released the update.", startedOn, finishedOn, url: "https://status.search.google.com/",
});
const NOVEMBER = update("2026-11-10", "2026-11-24");
const clicks: UpdateLine = countLine("clicks", "clicks", (value) => String(value));
const change = (over: Partial<UpdateChange> = {}): UpdateChange => ({
  updateId: NOVEMBER._id, duringDays: { from: "2026-11-10", to: "2026-11-24" }, beforeDays: { from: "2026-10-20", to: "2026-11-03" }, soFar: false, during: { clicks: 80 }, before: { clicks: 100 }, ...over,
});
const inWords = (children: ReactNode) => <NextIntlClientProvider locale="en" messages={en}>{children}</NextIntlClientProvider>;

beforeEach(() => {
  params.now = "";
  replace.mockReset();
});

describe("where the grey goes", () => {
  const days = Array.from({ length: 31 }, (_, at) => ({ day: new Date(Date.UTC(2026, 10, 1 + at)).toISOString().slice(0, 10), x: at * 10 }));
  const bounds = { left: 0, right: 300, newest: "2026-12-01" };

  it("runs from the day an update started to the day it finished", () => {
    expect(placeBands([NOVEMBER], days, bounds)).toEqual([expect.objectContaining({ from: 90, to: 230, logoX: 90, early: false })]);
  });

  it("runs from the chart's left edge for one already running, with no start line, and to the newest day for one still running", () => {
    expect(placeBands([update("2026-10-20", "2026-11-03")], days, bounds)).toEqual([expect.objectContaining({ from: 0, to: 20, early: true })]);
    expect(placeBands([update("2026-11-25", null)], days, bounds)).toEqual([expect.objectContaining({ from: 240, to: 300, early: false })]);
  });

  it("is never too narrow to see, and stays inside the chart", () => {
    expect(placeBands([update("2026-11-05", "2026-11-05")], days, bounds)[0]).toMatchObject({ from: 40, to: 40 + GOOGLE_UPDATE_LOOK.stretch.least });
    expect(placeBands([update("2026-12-01", "2026-12-01")], days, bounds)[0]).toMatchObject({ from: 296, to: 300 });
  });

  it("keeps the logos of two that overlap apart, each grey at its own dates", () => {
    const [first, second] = placeBands([update("2026-11-10", "2026-11-24"), update("2026-11-11", "2026-11-12")], days, bounds);
    expect([first.logoX, second.logoX]).toEqual([90, 90 + GOOGLE_UPDATE_LOOK.apart]);
    expect(second).toMatchObject({ from: 100, to: 110 });
  });
});

describe("over bars that cover several days", () => {
  // August and September as bars 100 wide with 20 between them.
  const months = { days: ["2026-08-01", "2026-09-01"], lasts: ["2026-08-31", "2026-09-30"] };
  const sides = (day: string, side: "start" | "end") => ({ "2026-08-01": { start: 0, end: 100 }, "2026-09-01": { start: 120, end: 220 } })[day]?.[side] ?? null;
  const spot = daySpot(months.days, months.lasts, sides);

  it("an update stands over its own month's bar, from its first day to the end of its last", () => {
    const [band] = placeBands([update("2026-08-18", "2026-08-21")], months.days.map((day, at) => ({ day, x: 50 + at * 120 })), { left: 0, right: 220, newest: "2026-09-30" }, spot);
    expect(band.from).toBeCloseTo((17 / 31) * 100);
    expect(band.to).toBeCloseTo((21 / 31) * 100);
  });

  it("a day's bar is its own two edges, a line's point has none, and a day no bar covers is left to the dates either side", () => {
    expect([spot("2026-08-01", "start"), spot("2026-09-30", "end")]).toEqual([0, 220]);
    expect(daySpot(months.days, months.lasts, () => 50)("2026-08-18", "start")).toBeNull();
    expect(daySpot(["2026-12-05", "2026-12-09"], ["2026-12-05", "2026-12-09"], sides)("2026-12-07", "start")).toBeNull();
  });
});

describe("over a line of months", () => {
  const days = ["2026-10-01", "2026-11-01", "2026-12-01"];
  const lasts = ["2026-10-31", "2026-11-30", "2026-12-18"];
  const spot = monthSpot(days, lasts, (day) => days.indexOf(day) * 100, { from: 0, to: 200 });

  it("a month's days spread either side of its point, so an update in the last month is there to see", () => {
    const [band] = placeBands([update("2026-12-02", "2026-12-18")], days.map((day, at) => ({ day, x: at * 100 })), { left: 0, right: 200, newest: "2026-12-18" }, spot);
    expect([Math.round(band.from), Math.round(band.to)]).toEqual([153, 200]);
    const [november] = placeBands([NOVEMBER], days.map((day, at) => ({ day, x: at * 100 })), { left: 0, right: 200, newest: "2026-12-18" }, spot);
    expect([Math.round(november.from), Math.round(november.to)]).toEqual([80, 130]);
  });

  it("leaves weeks and days where their dates put them", () => {
    expect(monthSpot(["2026-11-02", "2026-11-09"], ["2026-11-08", "2026-11-15"], () => 0, { from: 0, to: 100 })("2026-11-03", "start")).toBeNull();
    expect(monthSpot(["2026-11-30", "2026-12-01"], ["2026-11-30", "2026-12-01"], () => 0, { from: 0, to: 100 })("2026-12-01", "start")).toBeNull();
  });
});

describe("the change above the grey", () => {
  const bounds = { left: 0, right: 300 };

  it("stands a row higher where it would touch the one before, and inside the chart's edges", () => {
    const placed = placeChanges([{ words: "▼ 20%", middle: 100 }, { words: "▲ 8%", middle: 110 }, { words: "▼ 5%", middle: 200 }, { words: "▼ 49%", middle: 299 }], bounds);
    expect(placed.map((label) => label.row)).toEqual([0, 1, 0, 0]);
    expect(placed[3].x).toBeLessThan(299);
  });

  it("is a percentage for a count and a rate, and places for an average position, up always the better way", () => {
    expect([movedMark(-20, "count"), movedMark(10, "rate"), movedMark(1.2, "places"), movedMark(-0.4, "places")]).toEqual(["▼ 20%", "▲ 10%", "▲ 1.2", "▼ 0.4"]);
  });
});

describe("a line's figure from its added-up days", () => {
  const parts = { "0:clicks": 12, "0:impressions": 600, "1:clicks": 3, "1:impressions": 100, readers: 70 };
  const rate = (at: number): UpdateLine => ({ key: String(at), noun: "rate", moves: "rate", count: (all) => all[`${at}:clicks`], per: (all) => all[`${at}:impressions`], scale: 100, say: String });

  it("a rate is worked out from its parts, and several lines' rate from all their parts, never an average of rates", () => {
    expect(figureOf(rate(0), parts, 7)).toBe(2);
    expect(figureOf(together([rate(0), rate(1)], "Together"), parts, 7)).toBeCloseTo(15 / 7, 5);
  });

  it("people counted once a day are said as an average a day", () => {
    expect(figureOf(countLine("readers", "readers", String, { aDay: true }), parts, 7)).toBe(10);
  });

  it("has no change with nothing held, or nothing before to set it against", () => {
    expect(lineChange(clicks, change({ before: null }))).toEqual({ during: 80, before: null, moved: null });
    expect(lineChange(clicks, change({ before: { clicks: 0 } })).moved).toBeNull();
    expect(lineChange(clicks, change({ during: { clicks: 0 }, before: { clicks: 0 } })).moved).toBe(0);
  });
});

describe("a page that holds its own days", () => {
  const rows = [{ day: "2026-11-01", lastDay: "2026-11-01", n: 1 }, { day: "2026-11-02", n: 2 }, { day: "2026-11-04", n: 4 }];

  it("adds up the days inside, a day with no row as none, and holds nothing outside them", () => {
    const here = daysHere(rows, (row) => row.day, ({ n }) => ({ n }));
    if (here === "noDays" || !("sum" in here)) throw new Error("days were held");
    expect(here.newest).toBe("2026-11-04");
    expect(here.sum({ from: "2026-11-02", to: "2026-11-04" })).toEqual({ n: 6 });
    expect(here.sum({ from: "2026-10-31", to: "2026-11-02" })).toBeNull();
  });

  it("has no days where a row stands for a week", () => {
    expect(datedHere([...rows, { day: "2026-11-08", lastDay: "2026-11-14", n: 9 }], ({ n }) => ({ n }))).toBe("noDays");
  });
});

describe("the card while it's on", () => {
  const card = (on: Partial<ChartUpdates> = {}, changed: UpdateChange | null = change(), of = NOVEMBER) => render(inWords(
    <UpdateLengthCard update={of} x={160} y={230} width={900} stretch={{ from: 90, to: 230 }} on={{ source: "noDays", lines: [clicks], ...on, ...(changed ? { source: { sum: () => null, newest: null } } : {}) }} change={changed} />,
  )).container.querySelector<HTMLElement>("[data-google-update-card]")!;

  it("says the dates and how long it took, the two figures with their dates, the change, then Google's own words", () => {
    expect([...card().querySelectorAll("p")].map((line) => line.textContent)).toEqual([
      "10 to 24 November 2026. It took 14 days.", "80clicks, 10 to 24 November", "100clicks, 20 October to 3 November", "▼ 20% fewer", "Released the update.",
    ]);
  });

  it("opens beside the grey, never over it", () => {
    expect(card().style.left).toBe(`${230 + GOOGLE_UPDATE_LOOK.lengthCard.beside}px`);
  });

  it("says so far while an update is still running", () => {
    const text = card({}, change({ soFar: true }), update("2026-11-10", null)).textContent;
    expect(text).toContain("Started 10 Nov 2026. Still rolling out.");
    expect(text).toContain("clicks, 10 to 24 November so far");
  });

  it("gives each line its row where the chart draws several, all of them together first", () => {
    const visits = (at: number, noun: string): UpdateLine => countLine(`${at}`, noun, String);
    const lines = [visits(0, "Organic Search"), visits(1, "Direct")];
    const text = card({ lines, together: together(lines, "Together") }, change({ during: { 0: 80, 1: 20 }, before: { 0: 100, 1: 20 } })).textContent!;
    expect(text).toContain("Together120 to 100▼ 17%");
    expect(text).toContain("Organic Search100 to 80▼ 20%");
    expect(text).toContain("Direct20 to 200%");
  });

  it("says one click, an average as one, and a move too small to show as about the same", () => {
    expect(card({}, change({ during: { clicks: 1 }, before: { clicks: 2 } })).textContent).toContain("1click, 10 to 24 November");
    expect(card({ lines: [countLine("clicks", "readers", String, { aDay: true })] }, change({ during: { clicks: 150 } })).textContent).toContain("10readers a day, 10 to 24 November");
    expect(card({}, change({ during: { clicks: 1000 }, before: { clicks: 1003 } })).textContent).toContain("About the same");
    expect(card({}, change({ during: { clicks: 100 } })).textContent).toContain("No change");
  });

  it("puts a year on both dates when they're in two years", () => {
    const text = card({}, change({ beforeDays: { from: "2025-12-28", to: "2026-01-10" } })).textContent;
    expect(text).toContain("28 December 2025 to 10 January 2026");
  });

  it("from none to some shows both figures and no percentage, on its own and in a row", () => {
    const alone = card({}, change({ during: { clicks: 5 }, before: { clicks: 0 } })).textContent!;
    expect(alone).toContain("5clicks, 10 to 24 November");
    expect(alone).toContain("0clicks, 20 October to 3 November");
    expect(alone).not.toContain("%");
    const row = card({ lines: [countLine("0", "Organic Search", String), countLine("1", "Direct", String)] }, change({ during: { 0: 9, 1: 5 }, before: { 0: 11, 1: 0 } })).textContent!;
    expect(row).toContain("Direct0 to 5–");
  });

  it("says when its figures didn't load", () => {
    render(inWords(<UpdateLengthCard update={NOVEMBER} x={1} y={1} width={900} on={{ source: "noDays", lines: [] }} change={null} failed />));
    expect(screen.getByText(en.sites.googleUpdates.failed)).toBeInTheDocument();
  });

  it("says why there's no change, and never a guess", () => {
    expect(card({}, change({ during: null, before: null })).textContent).toContain(en.sites.googleUpdates.notHeld);
    expect(card({ source: "noDays", lines: [] }, null).textContent).toContain(en.sites.googleUpdates.noDays);
  });
});

describe("the drop-down", () => {
  const updates: ChartUpdates = { source: { sum: () => ({ clicks: 1 }), newest: "2026-11-30" }, lines: [clicks] };
  function Inside() {
    const google = useGoogleUpdates([{ day: "2026-11-01" }, { day: "2026-11-30" }]);
    return <span data-on={google.on !== null} data-top={google.top(8)} data-changes={google.changes.size} />;
  }
  const inCard = () => render(inWords(<ChartCard title="Clicks" exportName="site-clicks-2026-11-01-to-2026-11-30" updates={updates}><Inside /></ChartCard>));
  const probe = () => document.querySelector<HTMLElement>("[data-on]")!.dataset;

  it("is called Google updates, and opens on Off, when the chart reads and draws nothing more", () => {
    vi.mocked(useQuery).mockReturnValue([NOVEMBER]);
    inCard();
    expect(screen.getByRole("combobox", { name: "Google updates" })).toHaveValue("off");
    expect(probe()).toMatchObject({ on: "false", top: "8", changes: "0" });
    expect(vi.mocked(useQuery).mock.calls.some(([, args]) => args !== "skip" && (args as { running?: boolean }).running)).toBe(false);
  });

  it("is kept in the page's address, one for each chart, whatever dates are chosen", () => {
    vi.mocked(useQuery).mockReturnValue([NOVEMBER]);
    inCard();
    fireEvent.change(screen.getByRole("combobox", { name: "Google updates" }), { target: { value: "on" } });
    expect(replace).toHaveBeenCalledWith("/app?updates.site-clicks=on", { scroll: false });
    expect(updatesKey("site-clicks-2026-11-01-to-2026-11-30")).toBe(updatesKey("site-clicks-2026-10-01-to-2026-10-31"));
  });

  it("on, reads the updates already running too, works out each one's change, and makes room above the chart", () => {
    params.now = `${updatesKey("site-clicks")}=on`;
    vi.mocked(useQuery).mockReturnValue([NOVEMBER]);
    inCard();
    expect(probe()).toMatchObject({ on: "true", changes: "1", top: String(8 + GOOGLE_UPDATE_LOOK.change.row) });
    expect(vi.mocked(useQuery).mock.calls.some(([, args]) => args !== "skip" && (args as { running?: boolean }).running)).toBe(true);
  });

  it("hands the eye what it says above each update, and nothing while it's off", () => {
    vi.mocked(useQuery).mockReturnValue([NOVEMBER]);
    function Seen() {
      return <span data-seen={JSON.stringify(useSeesParts())} />;
    }
    const seen = () => JSON.parse(document.querySelector<HTMLElement>("[data-seen]")!.dataset.seen!) as Record<string, unknown>;
    const { unmount } = render(inWords(<><ChartCard title="Clicks" exportName="site-clicks" updates={updates}><Inside /></ChartCard><Seen /></>));
    expect(Object.keys(seen())).toEqual([]);
    unmount();
    params.now = `${updatesKey("site-clicks")}=on`;
    render(inWords(<><ChartCard title="Clicks" exportName="site-clicks" updates={{ source: { sum: ({ from }) => ({ clicks: from === "2026-11-10" ? 80 : 100 }), newest: "2026-11-30" }, lines: [clicks] }}><Inside /></ChartCard><Seen /></>));
    expect(seen()["googleUpdates site-clicks"]).toEqual([expect.objectContaining({ update: "November 2026 core update", figures: [{ figure: "clicks", whileItRan: "80", before: "100", change: "▼ 20%" }] })]);
  });

  it("isn't offered by a chart drawn from a check about once a month", () => {
    vi.mocked(useQuery).mockReturnValue([]);
    render(inWords(<ChartCard title="Traffic" updates="checks"><Inside /></ChartCard>));
    expect(screen.queryByRole("combobox", { name: "Google updates" })).toBeNull();
  });

  it("without a name, lasts as long as the chart is on screen and leaves the address alone", () => {
    vi.mocked(useQuery).mockReturnValue([NOVEMBER]);
    function Menu() {
      return <ChartUpdatesProvider updates={updates}><ChartCard title="x"><Inside /></ChartCard></ChartUpdatesProvider>;
    }
    render(inWords(<Menu />));
    act(() => {
      fireEvent.change(screen.getByRole("combobox", { name: "Google updates" }), { target: { value: "on" } });
    });
    expect(probe().on).toBe("true");
    expect(replace).not.toHaveBeenCalled();
  });
});
