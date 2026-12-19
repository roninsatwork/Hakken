import { fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { GainLossCard } from "./GainLossCard";

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

const STEPS = [
  { day: "2026-10-01", lastDay: "2026-10-01", label: "1 Oct", counts: { new: 240, up: 0, down: 0, lost: 120 } },
  { day: "2026-10-02", lastDay: "2026-10-02", label: "2 Oct", counts: { new: 260, up: 0, down: 0, lost: 300 } },
];
const SERIES = [
  { key: "new" as const, name: "Gained", colour: "#f59e0b" },
  { key: "lost" as const, name: "Lost", colour: "#3b82f6" },
];
const card = (over: Partial<Parameters<typeof GainLossCard>[0]> = {}) => render(
  <GainLossCard
    title="Keywords gained and lost"
    hint="Keywords Google started showing you for, and stopped."
    exportName="acme-new-and-lost"
    csv={() => "day,gained,lost"}
    host="acme-shop.test"
    from="2026-10-01"
    to="2026-10-02"
    step="day"
    steps={STEPS}
    series={SERIES}
    netLabel="Gained minus lost"
    startLegend="Gained"
    updates="checks"
    {...over}
  />,
);

/** The shared gain-and-loss card (search-console-new-and-lost-audit-2026-11-19.md). */
describe("GainLossCard", () => {
  it("says its title and hint, and offers the chart to download", () => {
    card();
    expect(screen.getByText("Keywords gained and lost")).toBeTruthy();
    expect(screen.getByText("Keywords Google started showing you for, and stopped.")).toBeTruthy();
    expect(screen.getByRole("button", { name: /download/i })).toBeTruthy();
  });

  it("with ticks, its Show menu picks the series, and says what to tick once none is", () => {
    card({ ticks: true });
    // No tick boxes over the chart: they're in the menu, shut until it's pressed (18 December 2026).
    expect(screen.queryByRole("checkbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /show/i }));
    const gained = screen.getByRole("checkbox", { name: "Gained" });
    expect(gained).toBeChecked();
    fireEvent.click(gained);
    expect(gained).not.toBeChecked();
    fireEvent.click(screen.getByRole("checkbox", { name: "Lost" }));
    expect(screen.getByText(/nothingBars|Tick something in the Show menu/)).toBeTruthy();
  });

  it("has no menu without ticks", () => {
    card();
    expect(screen.queryByRole("button", { name: /show/i })).toBeNull();
  });

  it("waits while the figures are on their way, and says why when there's nothing to draw", () => {
    const { container, unmount } = card({ loading: true });
    expect(container.querySelector('[data-part="gain-loss-waiting"]')).toBeTruthy();
    unmount();
    card({ empty: "Nothing in these dates." });
    expect(screen.getByText("Nothing in these dates.")).toBeTruthy();
    expect(document.querySelector('[data-part="gain-loss-waiting"]')).toBeNull();
  });
});
