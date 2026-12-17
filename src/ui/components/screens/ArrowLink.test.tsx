import { renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { describe, expect, it } from "vitest";

import { ArrowLink } from "./ArrowLink";

/** Admin's "Manage plans →" (docs/design-system/components/ArrowLink, 17 December 2026). */
describe("ArrowLink", () => {
  it("is one link, its words and a cream arrow, with no box", () => {
    render(<ArrowLink href="/admin/subscriptions">Manage plans</ArrowLink>);

    const link = screen.getByRole("link", { name: "Manage plans" });
    expect(link).toHaveAttribute("href", "/admin/subscriptions");
    expect(link.querySelector("svg")).toHaveClass("text-brand");
    expect(link.className).not.toMatch(/rounded|\bbg-|\bborder\b|underline/);
  });
});
