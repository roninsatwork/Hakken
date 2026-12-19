import { renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CodeBlock } from "./CodeBlock";

/** Raw data as it is (docs/design-system/components/CodeBlock, 17 December 2026). */
describe("CodeBlock", () => {
  it("writes an object out with indents, in a thin square line with nothing behind it", () => {
    render(<CodeBlock label="Request" value={{ model: "house-model", tokens: 120 }} />);

    const block = screen.getByText(/"model": "house-model"/).closest("[data-part=code-block]");
    expect(block).toHaveClass("border", "border-line");
    expect(block?.className).not.toMatch(/rounded|\bbg-/);
    expect(screen.getByText(/"tokens": 120/).tagName).toBe("PRE");
  });

  it("copies what it shows and says so", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    render(<CodeBlock label="Response" value="All done." />);

    fireEvent.click(screen.getByRole("button", { name: "Copy Response" }));

    expect(writeText).toHaveBeenCalledWith("All done.");
    expect(await screen.findByText("Copied")).toBeInTheDocument();
  });
});
