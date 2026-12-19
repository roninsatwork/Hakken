import { fireEvent, renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DayBars, dayBars } from "./DayBars";

/** A figure's days as small upright bars under it (docs/design-system/components/DayBars). */
const wide = (width: number) => vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width, height: 0, top: 0, left: 0, right: width, bottom: 0, x: 0, y: 0, toJSON: () => ({}) });

afterEach(() => vi.restoreAllMocks());

const HOVER = { days: ["1 Oct", "2 Oct", "3 Oct", "4 Oct"], figure: (value: number) => String(value), name: "Clicks" };

describe("DayBars", () => {
  it("draws a bar a day at the width it's given, in real pixels, never stretched", () => {
    wide(254);
    const { container } = render(<DayBars values={[1, 4, 0, 6]} colour="#38bdf8" label="Clicks each day in October" hover={HOVER} />);

    const drawing = screen.getByRole("img", { name: "Clicks each day in October" });
    expect(drawing).toHaveAttribute("width", "254");
    expect(drawing).not.toHaveAttribute("viewBox");
    expect(container.querySelectorAll("[data-day-bar]")).toHaveLength(4);
  });

  it("shows the day and its figure when a bar is pointed at, as every chart does", () => {
    wide(254);
    const { container } = render(<DayBars values={[70, 88, 70, 12]} colour="#38bdf8" label="Clicks" hover={HOVER} />);
    const zones = container.querySelectorAll('[data-part="day-bars-hover"] > div');
    expect(zones).toHaveLength(4);
    fireEvent.mouseMove(container.firstElementChild!, { clientX: 100, clientY: 10 });
    fireEvent.mouseEnter(zones[1]);

    expect(screen.getByText("2 Oct")).toBeInTheDocument();
    expect(screen.getByText("88")).toBeInTheDocument();
  });

  it("keeps a 1px stub for a day of nought, and the busiest day reaches the top", () => {
    const bars = dayBars([0, 10, 5], 90, 40);

    expect(bars[0]).toMatchObject({ height: 1, y: 39 });
    expect(bars[1]).toMatchObject({ height: 40, y: 0 });
    expect(bars[2].height).toBe(20);
  });

  it("leaves a gap between days, thinner once there are many", () => {
    expect(dayBars([1, 1], 40, 40)[0].width).toBe(18);
    expect(dayBars(new Array(90).fill(1), 254, 40)[0].width).toBeCloseTo(1.82, 1);
  });

  it("draws nothing until it knows its width", () => {
    wide(0);
    render(<DayBars values={[1, 4]} colour="#38bdf8" label="Clicks" hover={HOVER} />);
    expect(screen.queryByRole("img")).toBeNull();
  });
});
