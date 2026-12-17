import React from "react";
import { NextIntlClientProvider } from "next-intl";
import { fireEvent, render as renderBase, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useQuery } from "convex/react";
import messages from "../../../../messages/en.json";
import AdminDashboardPage from "./page";

// The screen resolves its copy through the catalogue, so it renders inside
// the same intl provider the root layout supplies.
function render(ui: React.ReactElement) {
  return renderBase(ui, {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <NextIntlClientProvider locale="en" messages={messages}>
        {children}
      </NextIntlClientProvider>
    ),
  });
}

// The screen reads the configured platform name, so copy is branded per
// deployment rather than carrying a hardcoded product name.
vi.mock("@/src/context/SystemSettingsContext", () => ({
  useSystemSettings: () => ({ platformName: "Acme Copilot" }),
}));


vi.mock("convex/react", () => ({ useQuery: vi.fn() }));

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

// Recharts needs a measured container, which jsdom does not give it. The data
// is asserted against the query's own tests; what matters here is the copy
// around the charts and that the page renders.
vi.mock("recharts", async () => {
  const stub = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  return {
    Area: stub,
    AreaChart: stub,
    Bar: stub,
    BarChart: stub,
    CartesianGrid: stub,
    Cell: stub,
    Line: stub,
    LineChart: stub,
    ResponsiveContainer: stub,
    Tooltip: stub,
    XAxis: stub,
    YAxis: stub,
  };
});

vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

const overview = {
  windowDays: 30,
  coverage: { complete: true, incomplete: [] as string[] },
  clients: { total: 4, healthy: 2, needsAttention: 1, unused: 1 },
  money: { projectedMrrGBP: 400, aiSpendUsd: 12.5, spendAsPercentOfRevenue: 3.1 },
  seats: { total: 12, active: 4, utilisation: 33 },
  todo: { pendingInvitations: 2, companiesWithNoPlan: 1 },
  planDistribution: [
    { name: "Studio", companies: 2 },
    { name: "No plan", companies: 1 },
  ],
  daily: [
    { day: "2026-07-26", questions: 0, aiCalls: 2, spendUsd: 0.1 },
    { day: "2026-07-27", questions: 5, aiCalls: 9, spendUsd: 0.4 },
  ],
  signInBands: [
    { day: "2026-07-27", didNotSignIn: 8, oneSession: 3, twoSessions: 1, threeSessions: 0, fourSessions: 0, fivePlusSessions: 0 },
  ],
  portfolio: [
    { companyId: "c_attention", name: "Ronins Website", planName: "Studio", mrrGBP: 200, people: 3, activeRecently: 1, quiet: 2, state: "NEEDS_ATTENTION" },
    { companyId: "c_unused", name: "New Client", planName: undefined, mrrGBP: 0, people: 0, activeRecently: 0, quiet: 0, state: "UNUSED" },
    { companyId: "c_healthy", name: "Happy Client", planName: "Studio", mrrGBP: 200, people: 2, activeRecently: 2, quiet: 0, state: "HEALTHY" },
  ],
};

describe("AdminDashboardPage", () => {
  let fixture: unknown;

  beforeEach(() => {
    vi.clearAllMocks();
    fixture = overview;
    vi.mocked(useQuery).mockImplementation(() => fixture as ReturnType<typeof useQuery>);
  });

  /**
   * What was here reported tokens, model mix and provider mix — the same view
   * the per-company AI Usage screen gives, aggregated, and an answer to neither
   * question a platform owner opens the front page to ask.
   */
  it("leads with how the clients are, not with tokens", () => {
    render(<AdminDashboardPage />);

    expect(screen.getByText("2 of 4 clients healthy · 1 need attention · 1 with nobody added.")).toBeInTheDocument();
    expect(screen.queryByText(/Model Logistics/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Provider Distribution/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Token Flux/i)).not.toBeInTheDocument();
  });

  /** A bare revenue figure hides the margin, which is the number that matters. */
  it("states revenue against what it costs to serve", () => {
    render(<AdminDashboardPage />);

    expect(screen.getByText("£400.00")).toBeInTheDocument();
    expect(screen.getByText("AI spend $12.50 · 3.1% of it")).toBeInTheDocument();
  });

  it("says how many seats are actually used", () => {
    render(<AdminDashboardPage />);

    expect(screen.getByText("of 12")).toBeInTheDocument();
    expect(screen.getByText("33% used in the last 30 days")).toBeInTheDocument();
  });

  it("names its charts, with no key under them: the hover names every line and band", () => {
    render(<AdminDashboardPage />);

    expect(screen.getByText("Activity")).toBeInTheDocument();
    expect(screen.getByText("AI spend")).toBeInTheDocument();
    expect(screen.getByText("How often people sign in")).toBeInTheDocument();
    // docs/design-system/README.md, "Charts": a hover, and no key under it.
    expect(screen.queryByText("Did not sign in")).not.toBeInTheDocument();
    expect(screen.queryByText("Questions people asked")).not.toBeInTheDocument();
    expect(screen.queryByText("All AI calls, including automation")).not.toBeInTheDocument();
  });

  /**
   * Unused and unhealthy are different problems, and the worst sorts first so
   * the reason to open the screen is the first thing read.
   */
  it("lists every client with its state, worst first, each openable", () => {
    render(<AdminDashboardPage />);

    const rows = screen.getAllByRole("row").slice(1);
    expect(within(rows[0]).getByText("Ronins Website")).toBeInTheDocument();
    expect(within(rows[0]).getByText("Needs attention")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Nobody added")).toBeInTheDocument();
    // The whole row opens the client, and ends in an arrow (docs/design-system/README.md).
    fireEvent.click(within(rows[0]).getByText("Ronins Website"));
    expect(push).toHaveBeenCalledWith("/admin/companies/c_attention");
  });

  it("raises what is worth doing", () => {
    render(<AdminDashboardPage />);

    expect(screen.getByText("2 invitations nobody has accepted")).toBeInTheDocument();
    expect(screen.getByText("1 client is on no plan")).toBeInTheDocument();
    // Each row opens where it's done.
    expect(screen.getByRole("link", { name: /2 invitations nobody has accepted/ })).toHaveAttribute("href", "/admin/users/invite");
  });

  /** A permanent panel of zeroes is the fault this whole pass has removed. */
  it("stays quiet when there is nothing to do", () => {
    fixture = { ...overview, todo: { pendingInvitations: 0, companiesWithNoPlan: 0 } };
    render(<AdminDashboardPage />);

    expect(screen.queryByText("Worth doing")).not.toBeInTheDocument();
  });

  it("says so plainly when every client is healthy", () => {
    fixture = {
      ...overview,
      clients: { total: 3, healthy: 3, needsAttention: 0, unused: 0 },
    };
    render(<AdminDashboardPage />);

    expect(screen.getByText("All 3 clients are healthy.")).toBeInTheDocument();
  });

  it("says so when there are no clients at all", () => {
    fixture = {
      ...overview,
      clients: { total: 0, healthy: 0, needsAttention: 0, unused: 0 },
      portfolio: [],
    };
    render(<AdminDashboardPage />);

    expect(screen.getByText("No clients yet.")).toBeInTheDocument();
  });

  /**
   * A month too busy to read in one pass used to be shown as a quiet one.
   * The figures still render — they are directionally true, and a blank screen
   * helps nobody — but the reader is told they are floors.
   */
  it("says when the month was too busy to read in full", () => {
    fixture = {
      ...overview,
      coverage: { complete: false, incomplete: ["messages", "logins"] },
    };
    render(<AdminDashboardPage />);

    expect(screen.getByText("Some figures are incomplete")).toBeInTheDocument();
    // The numbers are still there; only the claim to exactness is gone.
    expect(screen.getByText("£400.00")).toBeInTheDocument();
  });

  it("stays quiet when the month was read in full", () => {
    fixture = { ...overview };
    render(<AdminDashboardPage />);

    expect(screen.queryByText("Some figures are incomplete")).not.toBeInTheDocument();
  });
});
