import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ControlsBox } from "./ControlsBox";

describe("ControlsBox", () => {
  it("draws the search, then each drop-down, in one box with one line round it", () => {
    const { container } = render(
      <ControlsBox search={<input aria-label="Search reports" />}>
        <button type="button" data-part="filter">Type</button>
      </ControlsBox>,
    );

    const box = container.firstElementChild;
    expect(box).toHaveAttribute("data-part", "table-controls");
    expect(box).toHaveClass("border", "border-line");
    // The search comes first and fills what the drop-downs leave.
    expect(box?.firstElementChild).toContainElement(screen.getByRole("textbox", { name: "Search reports" }));
    expect(box?.firstElementChild).toHaveClass("flex-1");
    expect(box?.lastElementChild).toContainElement(screen.getByRole("button", { name: "Type" }));
  });

  it("puts a view switch first, in a cell of its own", () => {
    const { container } = render(<ControlsBox views={<span>Switch</span>} search={<input aria-label="Search" />} />);
    const box = container.firstElementChild;
    expect(box?.firstElementChild).toHaveTextContent("Switch");
    expect(box?.firstElementChild).toHaveClass("border-r");
  });

  it("draws nothing it wasn't given", () => {
    const { container } = render(<ControlsBox search={<input aria-label="Search" />} />);
    expect(container.firstElementChild?.children).toHaveLength(1);
  });
});
