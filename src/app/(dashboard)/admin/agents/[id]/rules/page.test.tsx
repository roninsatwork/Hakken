import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useMutation, useQuery } from "convex/react";
import type { Id } from "@/convex/_generated/dataModel";
import { renderWithProviders } from "@/src/test/renderWithProviders";
import AgentRulesPage from "./page";
import { RuleDeleteAction } from "@/src/app/(dashboard)/admin/_features/rules/RuleDeleteAction";

vi.mock("convex/react", () => ({
  useMutation: vi.fn(),
  useQuery: vi.fn(),
}));

const pushMock = vi.fn();
vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "agent_1234567890" }),
  useRouter: () => ({ push: pushMock }),
}));

vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

vi.mock("next-intl", () => ({
  NextIntlClientProvider: ({ children }: { children?: React.ReactNode }) => children,
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
}));

const RULE_ID = "rule_1234567890" as Id<"aiRules">;
const rulesData = {
  data: [{
    _id: RULE_ID,
    name: "Geography Extraction",
    trigger: "where are you based",
    instruction: "Answer with the London office address.",
    priority: "NORMAL" as const,
    isActive: true,
  }],
  totalCount: 1,
  totalPages: 1,
};

describe("AgentRulesPage", () => {
  const deleteRuleMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useQuery).mockReturnValue(rulesData as unknown as ReturnType<typeof useQuery>);
    vi.mocked(useMutation).mockReturnValue(deleteRuleMock as unknown as ReturnType<typeof useMutation>);
    deleteRuleMock.mockResolvedValue(null);
  });

  it("keeps the rule list visible before the delete dialog is requested", () => {
    renderWithProviders(<AgentRulesPage />);

    expect(screen.getByText("Geography Extraction")).toBeInTheDocument();
    expect(screen.queryByText("admin.agents.details.rules.deleteModal.title")).not.toBeInTheDocument();
  });

  it("opens a rule from its row, with no buttons beside it: switching and deleting are on the rule's page", () => {
    renderWithProviders(<AgentRulesPage />);

    // A row opens its page or carries buttons, never both (docs/design-system/components/RowActions).
    expect(screen.queryByRole("button", { name: "admin.agents.details.rules.table.tooltips.delete" })).not.toBeInTheDocument();
    expect(screen.getByText("admin.agents.details.rules.table.on")).toBeInTheDocument();
  });

  it("deletes a rule from its own page, after a yes, and goes back to the list", async () => {
    renderWithProviders(
      <RuleDeleteAction
        ruleId={RULE_ID}
        backHref="/admin/agents/agent_1/rules"
        labels={{ button: "Delete the rule", title: "Delete this rule?", description: "It goes.", warning: "No undo.", abort: "Cancel", confirm: "Yes, delete", failed: "Failed" }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Delete the rule" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByText("Delete this rule?")).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "Delete the rule" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, delete" }));
    await waitFor(() => expect(deleteRuleMock).toHaveBeenCalledWith({ id: RULE_ID }));
    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/admin/agents/agent_1/rules"));
  });
});
