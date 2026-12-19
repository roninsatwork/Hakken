import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useQuery } from "convex/react";
import { getFunctionName } from "convex/server";
import CompanySettingsDashboard from "./page";
import { useScreenDay } from "@/src/test/realTime";

type HookMock = {
  mockImplementation: (implementation: (...args: unknown[]) => unknown) => void;
  mockReturnValue: (value: unknown) => void;
};

vi.mock("next/image", () => ({
  default: ({ unoptimized, alt, ...props }: React.ImgHTMLAttributes<HTMLImageElement> & { unoptimized?: boolean }) => {
    void unoptimized;
    return React.createElement("img", { ...props, alt: alt ?? "" });
  },
}));

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string, values?: Record<string, string | number>) => {
    const labels: Record<string, string> = {
      "charts.daily": "Daily",
      "charts.monthly": "Monthly",
      "charts.noData": "No chart data",
      "charts.weekly": "Weekly",
      "leaderboards.empty": "No leaderboard rows",
      "metrics.activeContext": "Active Users",
      "metrics.activeSub": "Current team",
      "metrics.burnSub": "Estimated spend",
      "metrics.logisticBurn": "AI Cost",
      "metrics.messagesSent": "Messages",
      "metrics.messagesSub": "Total messages",
      "metrics.mrr": "MRR",
      "metrics.mrrSub": "Monthly recurring revenue",
      "noOrganization": "No organization linked to this account.",
      "organization.title": "Organization Dashboard",
      "organization.description": "Team AI usage",
      "providers.title": "Provider Usage",
      "providers.subtitle": "Spend by provider",
      "providers.nameHeader": "Provider",
      "providers.costHeader": "Cost",
      "providers.calls": "{count} calls",
      "providers.empty": "No provider rows",
      "leaderboards.topTeamMembers": "Top Team Members",
      "leaderboards.topActiveAgents": "Top Active Agents",
      "leaderboards.memberHeader": "Team member",
      "leaderboards.agentHeader": "Agent",
      "leaderboards.messagesHeader": "Messages",
      "leaderboards.costHeader": "Cost",
      "leaderboards.autonomousProcess": "Autonomous Process",
    };
    return (labels[key] ?? key).replace(/\{(\w+)\}/g, (_match, name: string) => String(values?.[name] ?? ""));
  },
}));

/** The address the date menu reads and writes (calendar-periods-plan.md, phase 7). */
const nav = vi.hoisted(() => ({ search: "", replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.search),
  usePathname: () => "/app/settings",
  useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
}));

vi.mock("framer-motion", () => ({
  motion: new Proxy(
    {},
    {
      get: (_target, tag: string) => {
        const MotionComponent = React.forwardRef<HTMLElement, React.HTMLAttributes<HTMLElement>>(({ children, ...props }, ref) =>
          React.createElement(tag, { ...props, ref }, children)
        );
        MotionComponent.displayName = `MotionMock(${tag})`;
        return MotionComponent;
      },
    }
  ),
}));

vi.mock("recharts", () => {
  const Shell = ({ children }: { children?: React.ReactNode }) => {
    const visibleChildren = React.Children.toArray(children).filter(
      (child) => !React.isValidElement(child) || typeof child.type !== "string" || !["defs", "linearGradient", "stop"].includes(child.type)
    );

    return <div>{visibleChildren}</div>;
  };
  return {
    Area: Shell,
    AreaChart: Shell,
    CartesianGrid: Shell,
    ResponsiveContainer: Shell,
    Tooltip: Shell,
    XAxis: Shell,
    YAxis: Shell,
  };
});

const metrics = {
  aggregates: {
    activeUsers: 3,
    aggregationType: "day",
    mrr: 99,
    totalCostUsd: 1.23456,
    totalMessages: 42,
  },
  providerDistribution: [{ providerKey: "openai", calls: 7, cost: 0.1234 }],
  timeline: [{ date: "2026-06-01", cost: 1.23, messages: 42 }],
  topAgents: [{ id: "agent_1", name: "Sales Agent", avatar: "/agent.png", interactions: 12, cost: 0.25 }],
  topUsers: [{ id: "user_1", name: "Ada", image: "/ada.png", email: "ada@example.com", messages: 20, cost: 0.5 }],
};

function getConvexPath(functionReference: unknown) {
  try {
    return getFunctionName(functionReference as never);
  } catch {
    const maybeReference = functionReference as { _path?: unknown; name?: unknown };
    return typeof maybeReference._path === "string" ? maybeReference._path : typeof maybeReference.name === "string" ? maybeReference.name : "";
  }
}

describe("CompanySettingsDashboard", () => {
  beforeEach(() => {
    // Wednesday 21 October 2026: the menu opens on This month, 1 to 21 October (Anthony, 17 December 2026).
    useScreenDay("2026-10-21");
    nav.search = "";
    vi.clearAllMocks();
    (useQuery as unknown as HookMock).mockImplementation((queryFn: unknown, args: unknown) => {
      const path = getConvexPath(queryFn);
      if (path.includes("getMe")) return { _id: "user_1", name: "Ada", companyId: "company_1" };
      if (path.includes("getCompanyMetrics")) return args === "skip" ? undefined : metrics;
      return undefined;
    });
  });

  it("renders loading and no-organization states", () => {
    (useQuery as unknown as HookMock).mockReturnValue(undefined);
    const { container, rerender } = render(<CompanySettingsDashboard />);

    expect(container.querySelector(".animate-spin")).toBeInTheDocument();

    (useQuery as unknown as HookMock).mockImplementation((queryFn: unknown) => {
      const path = getConvexPath(queryFn);
      if (path.includes("getMe")) return { _id: "user_1", name: "Ada" };
      return undefined;
    });
    rerender(<CompanySettingsDashboard />);

    expect(screen.getByText("No organization linked to this account.")).toBeInTheDocument();
  });

  it("queries company metrics and renders populated organization analytics", () => {
    render(<CompanySettingsDashboard />);

    expect(useQuery).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      companyId: "company_1", timeframe: "custom",
      customStart: new Date("2026-10-01T00:00:00").getTime(), customEnd: new Date("2026-10-21T00:00:00").getTime() + 86399999,
    }));
    expect(screen.getByText("Organization Dashboard")).toBeInTheDocument();
    expect(screen.getByText("£99.00")).toBeInTheDocument();
    // A company's usage is Usage now, in credits; the model providers it ran on are not its to see (usage-credits-plan.md, step 6).
    expect(screen.queryByText("Provider Usage")).not.toBeInTheDocument();
    expect(screen.queryByText("AI Cost")).not.toBeInTheDocument();
    expect(screen.queryByText("OpenAI")).not.toBeInTheDocument();
    expect(screen.getByText("Ada")).toBeInTheDocument();
    expect(screen.getByText("Sales Agent")).toBeInTheDocument();

    // The Dates menu offers the eight periods, Last 2 weeks among them since 6 December 2026, and a choice is kept in the
    // address (sees-header-and-rolling-dates-plan.md).
    fireEvent.click(screen.getByRole("button", { name: /^label: thisMonth/ }));
    expect(screen.getAllByRole("menuitemradio").map((item) => item.firstElementChild?.textContent)).toEqual(["thisWeek", "lastWeek", "last2Weeks", "thisMonth", "lastMonth", "last3Months", "last6Months", "last12Months"]);
    fireEvent.click(screen.getByRole("menuitemradio", { name: /^last12Months/ }));
    expect(nav.replace).toHaveBeenCalledWith("/app/settings?period=last12Months", { scroll: false });
  });
});

afterEach(() => {
  vi.useRealTimers();
});
