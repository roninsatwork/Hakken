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
  // the same box for a note and a warning. He did not like a coloured or tinted background. Square since the new look
  // (docs/design-system/components/Notice, 17 December 2026), its icon split off by a line.
  it.each(["info", "warning", "problem", "done"] as const)("draws a %s in a thin grey outline with no fill", (tone) => {
    render(<Notice tone={tone}>The sitemap lists more pages than are read for this website.</Notice>);

    const box = screen.getByRole("status");
    expect(box).toHaveClass("border", "border-line");
    expect(box.className).not.toMatch(/rounded|\bbg-/);
    expect(box.className).not.toMatch(/border-warning/);
  });

  // Admin's amber, red and green boxes (docs/design-system/components/NoticeTones, agreed 17 December 2026): the tone
  // is its icon's shape and colour and a thin line down the left, never a fill. The shape carries it for a reader who
  // can't tell red from green.
  it.each([
    ["warning", "text-warning", "--color-warning"],
    ["problem", "text-destructive", "--color-destructive"],
    ["done", "text-success", "--color-success"],
  ] as const)("marks a %s with its icon's colour and a line down its left edge", (tone, colour, edge) => {
    render(<Notice tone={tone}>All 6 clients are healthy.</Notice>);

    const box = screen.getByRole("status");
    expect(box.querySelector("svg")).toHaveClass(colour);
    expect(box.className).toContain(`inset_2px_0_0_var(${edge})`);
  });
});
