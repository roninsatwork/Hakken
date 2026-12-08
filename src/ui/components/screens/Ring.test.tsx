import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Ring } from "./Ring";

/** A share of a whole as a ring (2 December 2026): the Overview's two strengths out of 1,000, drawn by hand until then. */
/** Every ring has its hover: its name and its figure. */
const READOUT = { heading: "Website strength", rows: [{ value: "300", label: "of 1,000" }] };

describe("Ring", () => {
  it("fills its share clockwise from the top, named in words", () => {
    const { container } = render(<Ring value={0.3} colour="#8b5cf6" label="Website strength: 300 out of 1,000" readout={READOUT} />);
    const svg = screen.getByRole("img", { name: "Website strength: 300 out of 1,000" });
    expect(svg).toHaveAttribute("width", "60");
    expect(svg).not.toHaveAttribute("viewBox");
    const filled = container.querySelector("[data-ring]") as SVGCircleElement;
    const around = 2 * Math.PI * 24;
    expect(filled.getAttribute("stroke-dasharray")).toBe(`${(0.3 * around).toFixed(1)} ${around.toFixed(1)}`);
    expect(filled.getAttribute("stroke")).toBe("#8b5cf6");
    expect(filled.getAttribute("transform")).toBe("rotate(-90 30 30)");
  });

  it("draws the track alone for none, and never past a whole", () => {
    const { container, rerender } = render(<Ring value={null} colour="#14b8a6" label="Home page strength: – out of 1,000" readout={READOUT} />);
    expect(container.querySelector("[data-ring]")).toBeNull();
    expect(container.querySelectorAll("circle")).toHaveLength(1);
    rerender(<Ring value={1.4} colour="#14b8a6" label="Home page strength" readout={READOUT} />);
    const around = (2 * Math.PI * 24).toFixed(1);
    expect(container.querySelector("[data-ring]")?.getAttribute("stroke-dasharray")).toBe(`${around} ${around}`);
  });

  it("shows its figures when pointed at, as every chart does", () => {
    // Anthony, 6 December 2026: "every chart needs a hover".
    const readout = { heading: "Website strength", rows: [{ value: "300", label: "of 1,000" }, { value: "280", label: "In September" }] };
    const { container } = render(<Ring value={0.3} colour="#8b5cf6" label="Website strength: 300 out of 1,000" readout={readout} />);
    expect(screen.queryByText("In September")).toBeNull();
    const area = container.firstElementChild!;
    fireEvent.mouseEnter(area);
    fireEvent.mouseMove(area, { clientX: 20, clientY: 20 });
    expect(screen.getByText("Website strength")).toBeInTheDocument();
    expect(screen.getByText("In September")).toBeInTheDocument();
    fireEvent.mouseLeave(area);
    expect(screen.queryByText("In September")).toBeNull();
  });
});
