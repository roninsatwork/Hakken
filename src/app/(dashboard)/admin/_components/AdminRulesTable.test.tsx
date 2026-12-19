import { renderWithProviders as render, screen, fireEvent } from "@/src/test/renderWithProviders";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BrainCircuit } from "lucide-react";
import { AdminRulesTable, type AdminRuleTableRow } from "./AdminRulesTable";

const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

const baseRule = {
  _id: "rule_1",
  priority: "HIGH",
  name: "Escalate support risk",
  trigger: "risk",
  isActive: true,
} as AdminRuleTableRow;

function renderTable(overrides: Partial<Parameters<typeof AdminRulesTable>[0]> = {}) {
  const props = {
    rules: [baseRule],
    isLoading: false,
    emptyIcon: <BrainCircuit data-testid="empty-icon" />,
    emptyLabel: "No rules",
    page: 1,
    totalPages: 1,
    totalCount: 1,
    pageSize: 15,
    onPageChange: vi.fn(),
    getRowHref: (rule: AdminRuleTableRow) => `/admin/ai/rules/${rule._id}`,
    labels: {
      priority: "Priority",
      rule: "Rule",
      status: "Status",
      on: "On",
      off: "Off",
    },
    ...overrides,
  };

  return { ...render(<AdminRulesTable {...props} />), props };
}

describe("AdminRulesTable", () => {
  beforeEach(() => {
    push.mockClear();
  });

  it("renders shared rule rows and navigates on row click", () => {
    renderTable();

    fireEvent.click(screen.getByText("Escalate support risk"));

    expect(push).toHaveBeenCalledWith("/admin/ai/rules/rule_1");
  });

  it("says On or Off in words and carries no buttons: switching and deleting are on the rule's page", () => {
    renderTable({ rules: [baseRule, { ...baseRule, _id: "rule_2" as never, name: "Quiet rule", isActive: false }], totalCount: 2 });

    expect(screen.getByText("On")).toBeInTheDocument();
    expect(screen.getByText("Off")).toBeInTheDocument();
    // A row opens its page or carries buttons, never both (docs/design-system/components/RowActions).
    expect(screen.queryByRole("button", { name: /Delete|Deactivate|Activate/ })).not.toBeInTheDocument();
  });

  it("renders the shared empty row", () => {
    renderTable({ rules: [], totalCount: 0 });

    expect(screen.getByText("No rules")).toBeInTheDocument();
  });
});
