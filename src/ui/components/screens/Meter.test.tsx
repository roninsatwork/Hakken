import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Meter } from "./Meter";

/** A share drawn as a thin bar beside its number (2026-10-03 clean-up). */
describe("Meter", () => {
  it("fills its share of the track, never past either end", () => {
    const { container, rerender } = render(<Meter value={0.25} colour="#3b82f6" />);
    const fill = () => container.firstElementChild?.firstElementChild as HTMLElement | null;
    expect(fill()?.style.width).toBe("25%");

    rerender(<Meter value={1.7} />);
    expect(fill()?.style.width).toBe("100%");
    expect(fill()).toHaveClass("bg-brand");

    rerender(<Meter value={null} />);
    expect(fill()).toBeNull();
  });

  it("is hidden from a screen reader: the number beside it says it", () => {
    const { container } = render(<Meter value={0.5} />);

    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
  });

  /**
   * A whole in parts, side by side (2 December 2026): page one's top three beside the rest of it, and the Overview's
   * visits by search, both drawn by hand until then.
   */
  it("draws a whole in parts, each its share of what the hairs between them leave", () => {
    const { container } = render(<Meter size="md" parts={[{ key: "top", share: 0.25, colour: "#f97316" }, { key: "rest", share: 0.75, colour: "#3b82f6" }]} lit={null} bind={() => ({})} />);
    const part = (key: string) => container.querySelector(`[data-share="${key}"]`) as HTMLElement;
    // The browser writes the sum its own way round: what matters is the share and the hair taken off.
    expect(part("top").style.width).toMatch(/^calc\(0\.25 \* \(100% - 2px\)\)$/);
    expect(part("rest").style.width).toMatch(/^calc\(0\.75 \* \(100% - 2px\)\)$/);
    expect(part("top").style.background).toBe("rgb(249, 115, 22)");
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
  });

  it("leaves a part with no colour as the track, and steps the others back while one is pointed at", () => {
    const pointed: string[] = [];
    const { container } = render(
      <Meter
        size="lg"
        parts={[{ key: "branded", share: 0.5, colour: "#f97316" }, { key: "buying", share: 0.3, colour: "#3b82f6" }, { key: "outside", share: 0.2 }]}
        lit="branded"
        bind={(key) => ({ onMouseEnter: () => pointed.push(key) })}
      />,
    );
    const part = (key: string) => container.querySelector(`[data-share="${key}"]`) as HTMLElement;
    expect(part("outside").style.background).toBe("");
    expect(part("branded")).not.toHaveClass("opacity-40");
    expect(part("buying")).toHaveClass("opacity-40");
    fireEvent.mouseEnter(part("buying"));
    fireEvent.mouseEnter(part("outside"));
    expect(pointed).toEqual(["buying"]);
    expect(container.firstElementChild).toHaveClass("h-7");
  });
});
