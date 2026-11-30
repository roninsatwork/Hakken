import { renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { describe, expect, it } from "vitest";

import { Notice } from "./Notice";

/** The explanation box (2026-10-03 clean-up): one part where three sections drew about five. */
describe("Notice", () => {
  it("says what is going on, read out as a status, with its own button", () => {
    render(<Notice action={<button type="button">Undo</button>}>Three searches were removed.</Notice>);

    expect(screen.getByRole("status")).toHaveTextContent("Three searches were removed.");
    expect(screen.getByRole("button", { name: "Undo" })).toBeInTheDocument();
  });

  it("gives a warning its triangle in the warning colour", () => {
    render(<Notice tone="warning">Google has not finished adding up.</Notice>);

    expect(screen.getByRole("status").querySelector("svg")).toHaveClass("text-warning");
  });

  // The approved look (docs/plans/assets/notice-look/, look 3; Anthony, 2026-11-24): a thin grey outline and no fill,
  // the same box for a note and a warning. He did not like a coloured or tinted background.
  it.each(["info", "warning"] as const)("draws a %s in a thin grey outline with no fill", (tone) => {
    render(<Notice tone={tone}>The sitemap lists more pages than are read for this website.</Notice>);

    const box = screen.getByRole("status");
    expect(box).toHaveClass("rounded-[12px]", "border", "border-border-dim", "p-4");
    expect(box.className).not.toMatch(/\bbg-/);
    expect(box.className).not.toMatch(/border-warning/);
  });
});
