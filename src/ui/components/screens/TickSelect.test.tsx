import { fireEvent, renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { describe, expect, it, vi } from "vitest";

import { TickSelect } from "./TickSelect";

const WEBSITES = [
  { key: "handlestore.com", label: "handlestore.com" },
  { key: "handles4u.co.uk", label: "handles4u.co.uk" },
  { key: "doorhandlecompany.co.uk", label: "doorhandlecompany.co.uk" },
];

/**
 * A tick list's chip says what's ticked after its label ("Show: All questions"). With empty "every" words it shows the
 * label alone while every choice is ticked (Anthony, 27 November 2026, on the keyword page's chart: "Just - Tracked
 * Websites"). Once one is left out it shows its label alone, drawn grey, never the names ticked (Anthony, 1 December 2026:
 * "this drop down should not show the selected in the heading like this, this is awful ux").
 */
describe("a tick list's chip", () => {
  it("says its label and its every words when every choice is ticked", () => {
    render(<TickSelect label="Show" everyWord="All websites" choices={WEBSITES} ticked={WEBSITES.map((one) => one.key)} onChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Show: All websites" })).toBeInTheDocument();
  });

  it("shows its label alone when its every words are empty and every choice is ticked", () => {
    render(<TickSelect label="Tracked websites" everyWord="" choices={WEBSITES} ticked={WEBSITES.map((one) => one.key)} onChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Tracked websites" })).toBeInTheDocument();
  });

  it("shows its label alone, grey, once one is left out, never the names ticked", () => {
    render(<TickSelect label="Websites" everyWord="Every website" choices={WEBSITES} ticked={["handlestore.com", "handles4u.co.uk"]} onChange={vi.fn()} />);
    const chip = screen.getByRole("button", { name: "Websites" });
    expect(chip).toHaveClass("bg-foreground/[0.06]");
    expect(chip.textContent).not.toContain("handlestore.com");
  });

  it("never says every one for as many ticks as choices when they aren't the same ones", () => {
    // Three websites ticked on other dates, two of them gone from these (18 December 2026).
    render(<TickSelect label="Websites" everyWord="Every website" choices={WEBSITES} ticked={WEBSITES.map((one, at) => (at === 0 ? one.key : `gone-${at}.com`))} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Websites" }));
    expect(screen.getByRole("button", { name: "Select all" })).toBeEnabled();
  });

  it("shows its label alone with nothing ticked", () => {
    render(<TickSelect label="Websites" everyWord="Every website" choices={WEBSITES} ticked={[]} onChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Websites" })).toBeInTheDocument();
  });
});
