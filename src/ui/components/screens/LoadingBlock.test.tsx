import { renderWithProviders as render } from "@/src/test/renderWithProviders";
import { describe, expect, it } from "vitest";

import { LoadingBlock } from "./LoadingBlock";

/** The grey block a part shows while it loads (the new look, docs/design-system). */
describe("LoadingBlock", () => {
  it("says it's loading, square and with no box, at the height it's given", () => {
    const { container } = render(<LoadingBlock className="h-24" label="Loading" />);
    const block = container.firstElementChild!;

    expect(block).toHaveAttribute("aria-busy", "true");
    expect(block).toHaveAttribute("aria-label", "Loading");
    expect(block).toHaveClass("h-24", "animate-pulse");
    expect(block.className).not.toMatch(/rounded|border|shadow/);
  });
});
