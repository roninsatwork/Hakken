import { renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { describe, expect, it } from "vitest";
import { Search } from "lucide-react";

import { SectionBar } from "./SectionBar";

/** The numbered bar that starts each part of a page (docs/design-system/components/SectionBar). */
describe("SectionBar", () => {
  it("names the part as a heading, with its number counted from 01", () => {
    render(<SectionBar number={1} icon={<Search />} title="Search Console" />);

    expect(screen.getByRole("heading", { level: 2, name: "Search Console" })).toBeInTheDocument();
    expect(screen.getByText("01")).toHaveClass("font-mono", "text-muted");
  });

  it("is a thin line above and below with nothing behind it, never a box", () => {
    const { container } = render(<SectionBar number={12} title="Reading room" />);

    const bar = container.querySelector('[data-part="section-bar"] > div');
    expect(bar).toHaveClass("h-11", "border-y", "border-line");
    expect(bar?.className).not.toMatch(/rounded|\bbg-/);
    expect(screen.getByText("12")).toBeInTheDocument();
  });

  it("puts its description under the bar, and leaves it out when there's none", () => {
    const { rerender } = render(<SectionBar number={2} title="Google Analytics" description="Visits from every source." />);
    expect(screen.getByText("Visits from every source.")).toHaveClass("text-secondary");

    rerender(<SectionBar number={2} title="Google Analytics" />);
    expect(screen.queryByText("Visits from every source.")).toBeNull();
  });
});
