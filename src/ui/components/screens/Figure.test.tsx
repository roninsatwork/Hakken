import { renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { describe, expect, it, vi } from "vitest";

import { Figure, FigureRow } from "./Figure";

vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());

/**
 * The number box every screen draws its headline figures with (2026-10-03
 * clean-up): Sites', Search Console's and admin's own copies became this.
 */
describe("Figure", () => {
  it("says what it is, the number and the line under it", () => {
    render(<Figure label="Keywords" value="807" detail="▲ 12 since 3 Sep" />);

    expect(screen.getByText("Keywords")).toBeInTheDocument();
    expect(screen.getByText("807")).toHaveClass("font-mono", "text-[32px]");
    expect(screen.getByText("▲ 12 since 3 Sep")).toBeInTheDocument();
  });

  it("opens the records behind it, and says so with an arrow", () => {
    render(<Figure label="Keywords" value="807" href="/app/sites/s/keywords" />);

    expect(screen.getByRole("link", { name: /Keywords →/ })).toHaveAttribute("href", "/app/sites/s/keywords");
  });

  it("draws no wash behind a figure, and drops its frame inside a panel", () => {
    const { container, rerender } = render(<Figure label="Cost" value="$7.85" />);
    expect(container.firstElementChild?.className).not.toMatch(/\bbg-/);

    rerender(<Figure label="Cost" value="$7.85" framed={false} />);
    expect(container.firstElementChild).not.toHaveClass("border");
  });

  it("puts what the number means in the (i) beside its name, leaving only the change under the number", () => {
    const { container } = render(<Figure label="Average rating" value="4.9" detail={<span className="text-secondary">Your competitors average 5.0</span>} />);

    expect(screen.getByRole("button", { name: "About Average rating" })).toBeInTheDocument();
    expect(container.querySelector("[data-figure-about]")).toHaveTextContent("Your competitors average 5.0");
    expect(container.querySelector("[data-figure-about]")).toHaveAttribute("aria-hidden", "true");
    expect(container.querySelector(".mt-2.text-\\[12\\.5px\\]")).toBeNull();
  });

  it("keeps a change line under the number", () => {
    render(<Figure label="Reviews" value="15" detail={<span className="text-success">▲ 1 more</span>} about="How many reviews this office has on Google." />);

    expect(screen.getByText("▲ 1 more")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "About Reviews" })).toBeInTheDocument();
  });

  it("lays a row of figures out four across on a wide screen", () => {
    const { container } = render(<FigureRow><Figure label="A" value="1" /><Figure label="B" value="2" /></FigureRow>);

    expect(container.firstElementChild).toHaveClass("xl:grid-cols-4");
  });

  it("draws a row as one thin box split by lines, never a rounded box each", () => {
    const { container } = render(<FigureRow><Figure label="A" value="1" /><Figure label="B" value="2" /></FigureRow>);

    expect(container.firstElementChild).toHaveClass("border-l", "border-t", "border-line");
    for (const figure of container.querySelectorAll("[data-part=figure]")) {
      expect(figure).toHaveClass("border-b", "border-r");
      expect(figure.className).not.toMatch(/rounded/);
    }
  });

  it("puts plain words handed in as the detail into the (i) too", () => {
    const { container } = render(<Figure label="Pairs" value="12" detail="Pages that take turns on one keyword." />);

    expect(container.querySelector("[data-figure-about]")).toHaveTextContent("Pages that take turns on one keyword.");
    expect(screen.getAllByText("Pages that take turns on one keyword.")).toHaveLength(1);
  });
});
