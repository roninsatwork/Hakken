import { fireEvent, renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { afterEach, describe, expect, it, vi } from "vitest";

import { deepestOf, RankRows, rankDots, rankTicks, rankX, type RankRow } from "./RankRows";

/** Where each website ranks, a row per keyword (docs/design-system/components/RankRows). */
const wide = (width: number) => vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width, height: 0, top: 0, left: 0, right: width, bottom: 0, x: 0, y: 0, toJSON: () => ({}) });

afterEach(() => vi.restoreAllMocks());

const HOVER = { position: "Position", page: "Page" };
const ROWS: RankRow[] = [
  {
    key: "ai agency",
    label: "ai agency",
    href: "/app/insights/site/pages/page/keyword?keyword=ai+agency",
    dots: [
      { key: "ronins.co.uk", name: "ronins.co.uk", position: 9, colour: "#f97316", page: "/ai-agency/", yours: true },
      { key: "agency-one.co.uk", name: "agency-one.co.uk", position: 2, colour: "#3b82f6", page: "agency-one.co.uk/ai-agency/" },
    ],
  },
  {
    key: "ai agency london",
    label: "ai agency london",
    dots: [
      { key: "ronins.co.uk", name: "ronins.co.uk", position: 12, colour: "#f97316", yours: true },
      { key: "agency-four.io", name: "agency-four.io", position: 64, colour: "#94a3b8" },
    ],
  },
];

describe("RankRows", () => {
  it("draws a figure column between the names and the dots when asked, its whole name on hover, a dash where a row has none", () => {
    wide(600);
    const rows: RankRow[] = [{ ...ROWS[0], figure: "2,400" }, ROWS[1]];
    const { container } = render(<RankRows rows={rows} heading="Keyword" label="Where each website ranks" hover={HOVER} figure={{ heading: "Volume", about: "Searches a month" }} />);

    expect(container.querySelector('[data-part="rank-figure-heading"]')).toHaveAttribute("title", "Searches a month");
    expect([...container.querySelectorAll('[data-part="rank-figure"]')].map((cell) => cell.textContent)).toEqual(["2,400", "–"]);
  });

  it("draws no figure column unless asked", () => {
    wide(600);
    const { container } = render(<RankRows rows={ROWS} heading="Keyword" label="Where each website ranks" hover={HOVER} />);
    expect(container.querySelector('[data-part="rank-figure"]')).toBeNull();
  });

  it("draws a row per keyword and a dot per website, in real pixels, never stretched", () => {
    wide(600);
    const { container } = render(<RankRows rows={ROWS} heading="Keyword" label="Where each website ranks" hover={HOVER} />);

    const row = screen.getByRole("img", { name: "ai agency: agency-one.co.uk 2, ronins.co.uk 9" });
    expect(row).toHaveAttribute("width", "600");
    expect(row).not.toHaveAttribute("viewBox");
    expect(container.querySelectorAll("[data-rank-dot]")).toHaveLength(4);
  });

  it("opens a row's keyword when it has one, and leaves a row without one as plain words", () => {
    wide(600);
    render(<RankRows rows={ROWS} heading="Keyword" label="Where each website ranks" hover={HOVER} />);

    expect(screen.getByRole("link", { name: /^ai agency/ })).toHaveAttribute("href", ROWS[0].href);
    expect(screen.queryByRole("link", { name: /ai agency london/ })).toBeNull();
  });

  it("shows the website, its position and its page when a dot is pointed at, as every chart does", () => {
    wide(600);
    const { container } = render(<RankRows rows={ROWS} heading="Keyword" label="Where each website ranks" hover={HOVER} />);
    fireEvent.mouseMove(container.firstElementChild!, { clientX: 100, clientY: 60 });
    fireEvent.mouseEnter(container.querySelectorAll("[data-rank-dot]")[0]);

    expect(screen.getByText("agency-one.co.uk")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("agency-one.co.uk/ai-agency/")).toBeInTheDocument();
  });

  it("shows a dot's hover from a near miss too: a wider ring round each dot takes the pointer", () => {
    wide(600);
    const { container } = render(<RankRows rows={ROWS} heading="Keyword" label="Where each website ranks" hover={HOVER} />);
    const reach = container.querySelectorAll("[data-rank-reach]");
    expect(reach).toHaveLength(4);
    expect(Number(reach[0].getAttribute("r"))).toBeGreaterThan(Number(container.querySelectorAll("[data-rank-dot]")[0].getAttribute("r")));
    fireEvent.mouseMove(container.firstElementChild!, { clientX: 100, clientY: 60 });
    fireEvent.mouseEnter(reach[0]);
    expect(screen.getByText("agency-one.co.uk/ai-agency/")).toBeInTheDocument();
  });

  it("says the day a website was checked, when the screen gives one", () => {
    wide(600);
    const rows: RankRow[] = [{ key: "a", label: "a", dots: [{ key: "x", name: "x.co.uk", position: 3, colour: "#3b82f6", day: "2 November 2026" }] }];
    const { container } = render(<RankRows rows={rows} heading="Keyword" label="Where each website ranks" hover={{ ...HOVER, day: "Checked" }} />);
    fireEvent.mouseMove(container.firstElementChild!, { clientX: 100, clientY: 60 });
    fireEvent.mouseEnter(container.querySelectorAll("[data-rank-dot]")[0]);

    expect(screen.getByText("2 November 2026")).toBeInTheDocument();
    expect(screen.getByText("Checked")).toBeInTheDocument();
  });

  it("says a website's real position when it's below the deepest drawn", () => {
    wide(600);
    const { container } = render(<RankRows rows={ROWS} deepest={30} heading="Keyword" label="Where each website ranks" hover={HOVER} />);
    fireEvent.mouseMove(container.firstElementChild!, { clientX: 100, clientY: 100 });
    fireEvent.mouseEnter(container.querySelectorAll("[data-rank-dot]")[2]);

    expect(screen.getByText("64")).toBeInTheDocument();
  });

  it("reaches by itself to the lowest dot, from 30 to 100", () => {
    const row = (...positions: number[]) => ({ key: "k", label: "k", href: "#", dots: positions.map((position, at) => ({ key: String(at), name: String(at), position, colour: "#000" })) });
    expect(deepestOf([row(2, 9)])).toBe(30);
    // "mobile app developers companies": the page at 32 sits at 32, never on the 30 tick (the audit, 18 December 2026).
    expect(deepestOf([row(3), row(32)])).toBe(32);
    expect(deepestOf([row(64, 140)])).toBe(100);
  });

  it("puts position 1 on the left and anything at or below the deepest at the right", () => {
    expect(rankX(1, 600, 30)).toBe(11);
    expect(rankX(30, 600, 30)).toBe(589);
    expect(rankX(64, 600, 30)).toBe(589);
  });

  it("marks the usual steps up to the deepest", () => {
    expect(rankTicks(30)).toEqual([1, 5, 10, 20, 30]);
    expect(rankTicks(100)).toEqual([1, 5, 10, 20, 30, 50, 100]);
  });

  it("draws yours last, in front, and stands websites at the same position one above the other", () => {
    const dots = rankDots([
      { key: "you", name: "ronins.co.uk", position: 4, colour: "#f97316", yours: true },
      { key: "a", name: "agency-one.co.uk", position: 4, colour: "#3b82f6" },
    ]);

    expect(dots.map((dot) => dot.key)).toEqual(["a", "you"]);
    expect(dots[0].y).not.toBe(dots[1].y);
  });
});
