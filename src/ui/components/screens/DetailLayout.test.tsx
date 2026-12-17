import { renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { describe, expect, it, vi } from "vitest";
import { Activity, Settings } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { DetailLayout } from "./DetailLayout";

vi.mock("next/navigation", () => ({
  usePathname: vi.fn(),
  useSearchParams: vi.fn(),
}));

describe("DetailLayout", () => {
  const tabs = [
    { label: "Dashboard", href: "/admin/companies/company-1", icon: Activity },
    { label: "Settings", href: "/admin/companies/company-1/settings", icon: Settings },
  ];

  it("renders a shared detail header, actions, tabs, and content", () => {
    vi.mocked(usePathname).mockReturnValue("/admin/companies/company-1/settings");
    vi.mocked(useSearchParams).mockReturnValue(new URLSearchParams() as never);

    render(
      <DetailLayout
        title="Acme Workspace"
        description="Manage workspace settings."
        leading={<div aria-label="Workspace icon" />}
        actions={<button type="button">Back</button>}
        tabs={tabs}
        rootHref="/admin/companies/company-1"
      >
        <section>Detail body</section>
      </DetailLayout>
    );

    expect(screen.getByRole("heading", { name: "Acme Workspace" })).toBeInTheDocument();
    expect(screen.getByText("Manage workspace settings.")).toBeInTheDocument();
    expect(screen.getByLabelText("Workspace icon")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Settings" })).toHaveClass("border-brand");
    expect(screen.getByText("Detail body")).toBeInTheDocument();
  });

  it("rules off the header above the tab strip", () => {
    vi.mocked(usePathname).mockReturnValue("/admin/companies/company-1");
    vi.mocked(useSearchParams).mockReturnValue(new URLSearchParams() as never);

    render(
      <DetailLayout
        title="Acme Workspace"
        tabs={tabs}
        rootHref="/admin/companies/company-1"
      >
        <section>Detail body</section>
      </DetailLayout>
    );

    // Every tabbed section wears title, rule, tabs (2026-08-22). Since the new look (docs/design-system/components/
    // DetailLayout, 17 December 2026) the rule is the tab strip's own top line: the tabs sit between two thin lines.
    // The whole company section once lost its line by an element quietly dropping its classes, so it's held here.
    const header = screen.getByRole("heading", { name: "Acme Workspace" }).closest("header");
    const strip = screen.getByRole("link", { name: "Dashboard" }).closest("[data-part=tabs]");

    expect(strip).toHaveClass("border-y", "border-line");
    expect(header?.compareDocumentPosition(strip as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("puts the way back to the list on its own quiet row above the title", () => {
    vi.mocked(usePathname).mockReturnValue("/admin/companies/company-1");
    vi.mocked(useSearchParams).mockReturnValue(new URLSearchParams() as never);

    render(
      <DetailLayout
        title="Acme Workspace"
        back={{ label: "Companies", href: "/admin/companies" }}
        tabs={tabs}
        rootHref="/admin/companies/company-1"
      >
        <section>Detail body</section>
      </DetailLayout>
    );

    const back = screen.getByRole("link", { name: "Companies" });
    expect(back).toHaveAttribute("href", "/admin/companies");
    expect(back.compareDocumentPosition(screen.getByRole("heading", { name: "Acme Workspace" }))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });
});
