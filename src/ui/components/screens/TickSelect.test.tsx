import { renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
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
 * Websites"), and names the ticked ones as soon as one is left out.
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

  it("names what's ticked after its label once one is left out, even with empty every words", () => {
    render(<TickSelect label="Tracked websites" everyWord="" choices={WEBSITES} ticked={["handlestore.com", "handles4u.co.uk"]} onChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Tracked websites: handlestore.com, handles4u.co.uk" })).toBeInTheDocument();
  });
});
