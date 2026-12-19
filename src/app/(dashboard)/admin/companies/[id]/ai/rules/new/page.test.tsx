import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useMutation } from "convex/react";
import { renderWithProviders } from "@/src/test/renderWithProviders";
import NewCompanyRulePage from "./page";

/**
 * Written before the screen moved onto the shared field, so that it pins what
 * the screen does today rather than agreeing with whatever it does afterwards.
 *
 * The boxes are found by their placeholder, not their label. Today's labels are
 * not tied to their inputs at all — that is the fault the shared field exists to
 * fix, so it is the one handle that cannot be used to hold the screen still
 * while it changes.
 */

vi.mock("convex/react", () => ({
  useMutation: vi.fn(),
}));

const pushMock = vi.fn();
const COMPANY_ID = "company_1234567890";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
  useParams: () => ({ id: "company_1234567890" }),
}));

vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const NAME = "For example: Office address";
const TRIGGER = "For example: where are you based, what is your address";
const INSTRUCTION = "For example: Tell them our office is in London and offer to book a visit.";
const SUBMIT = "Create rule";

describe("NewCompanyRulePage", () => {
  const createRuleMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    createRuleMock.mockResolvedValue("rule_new");
    vi.mocked(useMutation).mockReturnValue(createRuleMock as unknown as ReturnType<typeof useMutation>);
  });

  const fillIn = () => {
    fireEvent.change(screen.getByPlaceholderText(NAME), { target: { value: "  Geography Extraction  " } });
    fireEvent.change(screen.getByPlaceholderText(TRIGGER), { target: { value: "  where are you based  " } });
    fireEvent.change(screen.getByPlaceholderText(INSTRUCTION), {
      target: { value: "  Answer with the London office address.  " },
    });
  };

  /**
   * The company id is the whole point of this screen: the same form without one
   * creates a rule that applies to every customer on the platform.
   */
  it("creates the rule against the company whose page it was opened from", async () => {
    renderWithProviders(<NewCompanyRulePage />);

    fillIn();
    { // A drop-down now, not a row of buttons (AGENTS.md, "No view switches").
      const option = screen.getByRole("option", { name: "HIGH" }) as HTMLOptionElement;
      fireEvent.change(option.closest("select") as HTMLSelectElement, { target: { value: option.value } });
    }
    fireEvent.click(screen.getByRole("button", { name: SUBMIT }));

    await waitFor(() => expect(createRuleMock).toHaveBeenCalled());
    expect(createRuleMock.mock.calls[0][0]).toEqual({
      companyId: COMPANY_ID,
      name: "Geography Extraction",
      trigger: "where are you based",
      instruction: "Answer with the London office address.",
      priority: "HIGH",
      isActive: true,
    });
  });

  it("creates a normal-priority rule when the tier is left alone", async () => {
    renderWithProviders(<NewCompanyRulePage />);

    fillIn();
    fireEvent.click(screen.getByRole("button", { name: SUBMIT }));

    await waitFor(() => expect(createRuleMock).toHaveBeenCalled());
    expect(createRuleMock.mock.calls[0][0]).toMatchObject({ priority: "NORMAL" });
  });

  it("will not create a rule until all three boxes are filled", () => {
    renderWithProviders(<NewCompanyRulePage />);

    expect(screen.getByRole("button", { name: SUBMIT })).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText(NAME), { target: { value: "Geography Extraction" } });
    fireEvent.change(screen.getByPlaceholderText(TRIGGER), { target: { value: "where are you based" } });
    expect(screen.getByRole("button", { name: SUBMIT })).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText(INSTRUCTION), {
      target: { value: "Answer with the London office address." },
    });
    expect(screen.getByRole("button", { name: SUBMIT })).toBeEnabled();
  });

  /**
   * True only since the screen moved onto the shared field. All three labels
   * were loose text before, so clicking one focused nothing and a screen reader
   * announced three unlabelled boxes.
   */
  it("gives every box a label that addresses it", () => {
    renderWithProviders(<NewCompanyRulePage />);

    expect(screen.getByLabelText("What to call this rule")).toBe(screen.getByPlaceholderText(NAME));
    expect(screen.getByLabelText("Words or phrases that set it off")).toBe(screen.getByPlaceholderText(TRIGGER));
    expect(screen.getByLabelText("The instruction, in your own words")).toBe(screen.getByPlaceholderText(INSTRUCTION));
  });

  /**
   * Two boxes both claimed the cursor before, so it landed in the second one.
   */
  it("starts the cursor in the first box", () => {
    renderWithProviders(<NewCompanyRulePage />);

    expect(screen.getByPlaceholderText(NAME)).toHaveFocus();
  });

  it("returns to the company's rules once the rule is created", async () => {
    renderWithProviders(<NewCompanyRulePage />);

    fillIn();
    fireEvent.click(screen.getByRole("button", { name: SUBMIT }));

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith(`/admin/companies/${COMPANY_ID}/ai/rules`));
  });
});
