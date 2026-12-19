import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { renderWithProviders as render } from "@/src/test/renderWithProviders";
import { useMutation, useQuery } from "convex/react";
import { convexPath } from "@/src/test/siteViewFixtures";
import { usePathname, useSearchParams } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CompanyDashboardLayout from "./layout";

type QueryMock = {
  mockImplementation: (implementation: (_query: unknown, args?: Record<string, unknown>) => unknown) => void;
};

vi.mock("convex/react", () => ({
  useMutation: vi.fn(() => vi.fn()),
  useQuery: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "company123" }),
  usePathname: vi.fn(),
  useSearchParams: vi.fn(),
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

// The Hakken tasks tab is named from the platform's name.
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

describe("CompanyDashboardLayout navigation", () => {
  let currentRole = "ADMIN";

  beforeEach(() => {
    currentRole = "ADMIN";
    vi.clearAllMocks();
    vi.mocked(usePathname).mockReturnValue("/admin/companies/company123/ai/models");
    vi.mocked(useSearchParams).mockReturnValue(new URLSearchParams() as never);
    (useQuery as unknown as QueryMock).mockImplementation((_query, args) => {
      if (args?.id === "company123") {
        return {
          _id: "company123",
          name: "Ronins Website",
          description: "Ronins Website Knowledge",
        };
      }

      return { role: currentRole };
    });
  });

  it("uses an AI dropdown in the company workspace tab row", () => {
    render(
      <CompanyDashboardLayout>
        <section>Company body</section>
      </CompanyDashboardLayout>
    );

    expect(screen.getByRole("heading", { name: "Ronins Website Workspace" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "AI" })).not.toBeInTheDocument();

    const aiTrigger = screen.getByRole("button", { name: "AI" });
    expect(aiTrigger).toHaveClass("border-brand");
    expect(aiTrigger).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(aiTrigger);

    const menu = screen.getByRole("menu");
    const expectedItems = [
      ["Overview", "/admin/companies/company123/ai"],
      // The company's Dashboard tab was an AI usage report under a name nobody
      // looking for AI usage would open. It lives here now.
      ["AI Usage", "/admin/companies/company123/ai/usage"],
      ["Value", "/admin/companies/company123/ai/money"],
      // The wiki replaced Knowledge in this menu (wiki-replaces-knowledge
      // plan, stage three): importing and reading both live on the Wiki.
      ["Wiki", "/admin/companies/company123/ai/pages"],
      // The wiki's map, a line of its own (wiki-sonae-catch-up-plan-2026-11-21.md, S2).
      ["Wiki map", "/admin/companies/company123/ai/pages/map"],
      // The wiki's long page became five (S6), each its own line.
      ["Add to the wiki", "/admin/companies/company123/ai/pages/add"],
      ["Waiting on you", "/admin/companies/company123/ai/pages/waiting"],
      ["Ask the wiki", "/admin/companies/company123/ai/pages/ask"],
      ["Check-up", "/admin/companies/company123/ai/pages/checkup"],
      ["Unanswered", "/admin/companies/company123/ai/unanswered"],
      // Saved Answers and Memory folded into the Wiki (one-brain-plan.md,
      // phase 3); their addresses redirect there.
      ["Skills", "/admin/companies/company123/ai/skills"],
      ["Prompt", "/admin/companies/company123/ai/prompt"],
      ["AI rules", "/admin/companies/company123/ai/rules"],
      ["AI models", "/admin/companies/company123/ai/models"],
      ["Decisions", "/admin/companies/company123/ai/decisions"],
      ["Evals", "/admin/companies/company123/ai/evals"],
      ["Chat logs", "/admin/companies/company123/ai/chat-logs"],
    ];

    for (const [label, href] of expectedItems) {
      // Whole names, so "Wiki" is never taken for "Wiki map"; the lit line also says it is selected.
      expect(within(menu).getByRole("menuitem", { name: new RegExp(`^${label}(.*selected)?$`) })).toHaveAttribute("href", href);
    }
    expect(within(menu).queryByRole("menuitem", { name: /Saved Answers/ })).not.toBeInTheDocument();
    expect(within(menu).queryByRole("menuitem", { name: /Memory/ })).not.toBeInTheDocument();

    expect(within(menu).getByRole("menuitem", { name: /AI models/ })).toHaveAttribute("aria-current", "page");
    expect(within(menu).getByLabelText("AI models selected")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /AI section/i })).not.toBeInTheDocument();
  });

  it("lights Wiki map, not Wiki, on the wiki's map", () => {
    vi.mocked(usePathname).mockReturnValue("/admin/companies/company123/ai/pages/map");

    render(
      <CompanyDashboardLayout>
        <section>Company body</section>
      </CompanyDashboardLayout>
    );

    fireEvent.click(screen.getByRole("button", { name: "AI" }));
    const menu = screen.getByRole("menu");
    expect(within(menu).getByRole("menuitem", { name: /^Wiki map/ })).toHaveAttribute("aria-current", "page");
    expect(within(menu).getByRole("menuitem", { name: /^Wiki$/ })).not.toHaveAttribute("aria-current");
  });

  it.each([
    ["/admin/companies/company123/ai/pages/add", "Add to the wiki"],
    ["/admin/companies/company123/ai/pages/waiting", "Waiting on you"],
    ["/admin/companies/company123/ai/pages/ask", "Ask the wiki"],
    ["/admin/companies/company123/ai/pages/checkup", "Check-up"],
    ["/admin/companies/company123/ai/pages/new-goal", "Wiki"],
    ["/admin/companies/company123/ai/pages/page123", "Wiki"],
  ])("lights the wiki's own line on %s", (pathname, label) => {
    vi.mocked(usePathname).mockReturnValue(pathname);

    render(
      <CompanyDashboardLayout>
        <section>Company body</section>
      </CompanyDashboardLayout>
    );

    fireEvent.click(screen.getByRole("button", { name: "AI" }));
    const menu = screen.getByRole("menu");
    const lit = within(menu).getAllByRole("menuitem").filter((item) => item.getAttribute("aria-current") === "page");
    expect(lit).toHaveLength(1);
    expect(lit[0]).toHaveAccessibleName(new RegExp(`^${label}(.*selected)?$`));
  });

  it("opens Websites straight away: a link, its menu down the left of the section", () => {
    vi.mocked(usePathname).mockReturnValue("/admin/companies/company123/websites/site/hold_1/keywords");

    render(
      <CompanyDashboardLayout>
        <section>Company body</section>
      </CompanyDashboardLayout>
    );

    // docs/plans/active/websites-section-menu-plan.md: no drop-down to open first.
    expect(screen.getByRole("link", { name: "Websites" })).toHaveAttribute("href", "/admin/companies/company123/websites");
    expect(screen.queryByRole("button", { name: "Websites" })).not.toBeInTheDocument();
  });

  it("uses dropdowns for directory and widget sections too", () => {
    vi.mocked(usePathname).mockReturnValue("/admin/companies/company123/widget");
    vi.mocked(useSearchParams).mockReturnValue(new URLSearchParams("section=integration") as never);

    render(
      <CompanyDashboardLayout>
        <section>Company body</section>
      </CompanyDashboardLayout>
    );

    expect(screen.queryByRole("link", { name: "Directory" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Widget" })).not.toBeInTheDocument();

    const directoryTrigger = screen.getByRole("button", { name: "Directory" });
    fireEvent.click(directoryTrigger);

    let menu = screen.getByRole("menu");
    expect(within(menu).getByRole("menuitem", { name: "Directory" })).toHaveAttribute(
      "href",
      "/admin/companies/company123/directory/users"
    );
    expect(within(menu).getByRole("menuitem", { name: "Invites" })).toHaveAttribute(
      "href",
      "/admin/companies/company123/directory/invites"
    );

    fireEvent.keyDown(document, { key: "Escape" });

    const widgetTrigger = screen.getByRole("button", { name: "Widget" });
    expect(widgetTrigger).toHaveClass("border-brand");

    fireEvent.click(widgetTrigger);
    menu = screen.getByRole("menu");

    expect(within(menu).getByRole("menuitem", { name: "Appearance" })).toHaveAttribute(
      "href",
      "/admin/companies/company123/widget"
    );
    expect(within(menu).getByRole("menuitem", { name: "Welcome screen" })).toHaveAttribute(
      "href",
      "/admin/companies/company123/widget?section=welcome-screen"
    );
    expect(within(menu).getByRole("menuitem", { name: "Conversation starters" })).toHaveAttribute(
      "href",
      "/admin/companies/company123/widget?section=conversation-starters"
    );
    expect(within(menu).getByRole("menuitem", { name: "Greeting" })).toHaveAttribute(
      "href",
      "/admin/companies/company123/widget?section=greeting"
    );
    expect(within(menu).getByRole("menuitem", { name: /Integration/ })).toHaveAttribute(
      "href",
      "/admin/companies/company123/widget?section=integration"
    );
    expect(within(menu).getByRole("menuitem", { name: /Integration/ })).toHaveAttribute("aria-current", "page");
    expect(within(menu).getByLabelText("Integration selected")).toBeInTheDocument();
  });

  it("offers Features to a platform administrator, after Widget", () => {
    currentRole = "SUPER_ADMIN";
    render(
      <CompanyDashboardLayout>
        <section>Company body</section>
      </CompanyDashboardLayout>
    );

    const features = screen.getByRole("link", { name: "Features" });
    expect(features).toHaveAttribute("href", "/admin/companies/company123/features");

    // Position matters: Anthony asked for it after Widget, and a tab row is
    // read in order.
    const tabRow = features.closest("div");
    const labels = Array.from(tabRow?.querySelectorAll("a, button") ?? []).map(
      (element) => element.textContent?.trim()
    );
    expect(labels.indexOf("Features")).toBe(labels.indexOf("Widget") + 1);
    // Plan and credits follows it, the last tab (plans-and-credit-packs-plan-2026-12-02.md).
    expect(labels.at(-1)).toBe("Plan and credits");
    expect(screen.getByRole("link", { name: "Plan and credits" })).toHaveAttribute("href", "/admin/companies/company123/plan");
  });

  it("does not offer Features to a workspace administrator", () => {
    // They would only find a refusal behind it — the screen locks them out too.
    render(
      <CompanyDashboardLayout>
        <section>Company body</section>
      </CompanyDashboardLayout>
    );

    expect(screen.queryByRole("link", { name: "Features" })).not.toBeInTheDocument();
  });

  it("deletes the company from its own page, only after a yes", async () => {
    // Delete left the Companies list's rows: a row opens its page or carries buttons, never both
    // (docs/design-system/components/RowActions).
    const deleteCompany = vi.fn().mockResolvedValue(null);
    vi.mocked(useMutation).mockImplementation(((reference: unknown) =>
      convexPath(reference).endsWith("deleteCompany") ? deleteCompany : vi.fn()) as never);
    render(
      <CompanyDashboardLayout>
        <section>Company body</section>
      </CompanyDashboardLayout>
    );

    fireEvent.click(screen.getByRole("button", { name: "Delete the company and its data" }));
    expect(deleteCompany).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Delete company" }));
    await waitFor(() => expect(deleteCompany).toHaveBeenCalledWith({ id: "company123" }));
  });
});
