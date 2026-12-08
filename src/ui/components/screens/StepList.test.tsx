import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StepList } from "./StepList";

describe("StepList", () => {
  it("lists each step's heading, the first open to start, and opens or closes one when pressed", () => {
    render(<StepList steps={[{ title: "Fix the main page", body: ["Put the search in the title.", "Add a case study."] }, { title: "Add a Flutter page", body: ["Make it only if you offer Flutter."] }]} />);
    const [first, second] = screen.getAllByRole("button");
    expect(first).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Add a case study.")).toBeInTheDocument();
    expect(screen.queryByText("Make it only if you offer Flutter.")).toBeNull();
    fireEvent.click(second as HTMLElement);
    expect(screen.getByText("Make it only if you offer Flutter.")).toBeInTheDocument();
    fireEvent.click(first as HTMLElement);
    expect(screen.queryByText("Add a case study.")).toBeNull();
  });
});
