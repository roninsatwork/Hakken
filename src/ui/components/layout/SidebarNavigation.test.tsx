import React from "react";
import { render, screen } from "@testing-library/react";
import { usePathname } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SidebarNavigation from "./SidebarNavigation";
import { NAV_ACTIVE_TEXT } from "./navStyles";
import { MENU_FEATURE_KEYS, MENU_FEATURES } from "@/convex/utils/coreModules";

const setIsSidebarOpen = vi.hoisted(() => vi.fn());
const useQueryMock = vi.hoisted(() => vi.fn());
const useMutationMock = vi.hoisted(() => vi.fn());

vi.mock("convex/react", () => ({
  useMutation: (...args: unknown[]) => useMutationMock(...args),
  useQuery: (...args: unknown[]) => useQueryMock(...args),
}));

vi.mock("@/convex/_generated/api", () => ({
  api: {
    agentRunApprovals: { getPendingApprovalCount: "agentRunApprovals:getPendingApprovalCount" },
    scheduler: { getPendingWorkflowApprovalCount: "scheduler:getPendingWorkflowApprovalCount" },
    companies: {
      getCompanyById: "companies:getCompanyById",
      getMyWorkspaceModules: "companies:getMyWorkspaceModules",
    },
    users: { getMe: "users:getMe", impersonateCompany: "users:impersonateCompany" },
  },
}));

vi.mock("@/src/context/UIContext", () => ({
  useUI: () => ({ isSidebarOpen: true, setIsSidebarOpen }),
}));

vi.mock("@/src/context/SystemSettingsContext", () => ({
  useSystemSettings: () => ({
    diagnosticRoutingEnabled: false,
    logoUrlDark: "",
    logoUrlLight: "",
    platformName: "Hakken",
  }),
}));

vi.mock("next-themes", () => ({
  useTheme: () => ({ systemTheme: "dark", theme: "dark" }),
}));

vi.mock("next/navigation", () => ({
  usePathname: vi.fn(),
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("next/image", () => ({
  default: ({ alt, ...props }: React.ImgHTMLAttributes<HTMLImageElement>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={alt ?? ""} {...props} />
  ),
}));

vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  motion: new Proxy(
    {},
    {
      get: (_target, tag: string) => {
        const MotionComponent = React.forwardRef<HTMLElement, React.HTMLAttributes<HTMLElement> & { layoutId?: string; transition?: unknown }>(
          ({ children, ...props }, ref) => {
            const domProps = { ...props };
            delete domProps.layoutId;
            delete domProps.transition;
            return React.createElement(tag, { ...domProps, ref }, children);
          }
        );
        MotionComponent.displayName = `MotionMock(${tag})`;
        return MotionComponent;
      },
    }
  ),
}));

const labels: Record<string, string> = {
  admin: "Administration",
  agentApprovals: "Agent Approvals",
  agentSkills: "Agent Skills",
  agents: "Agents",
  ai: "Artificial Intelligence",
  analytics: "Analytics",
  billing: "Billing",
  apiKeys: "API Keys",
  authDiagnostics: "Auth Diagnostics",
  chatLogs: "Chat Logs",
  companies: "Companies",
  connectors: "Connectors",
  dashboard: "Dashboard",
  governance: "Governance",
  governanceOverview: "Overview",
  aiRegister: "AI Register",
  governanceApprovals: "Approvals",
  auditTrail: "Audit Trail",
  policiesInForce: "Policies",
  globalKnowledge: "Global Knowledge",
  invitations: "Invitations",
  maintenance: "Maintenance",
  manageAgents: "Manage Agents",
  manageAi: "Manage AI",
  manageGlobalAi: "Manage Global AI",
  manageCompanies: "Manage Companies",
  manageWorkflows: "Manage Workflows",
  models: "Models",
  health: "Health",
  wikiCheckups: "Wiki check-ups",
  runningCosts: "Running Costs",
  rules: "Rules",
  schedules: "Schedules",
  scripts: "Scripts",
  settings: "Settings",
  systemAdmins: "System Admins",
  systemPrompt: "System Prompt",
  systemSettings: "System Settings",
  userManagement: "User Management",
  allUsers: "All Users",
  webhookDeliveries: "Webhook Deliveries",
  arcade: "Arcade",
  calls: "Calls",
  information: "Information",
  logs: "Logs",
  organization: "Organization",
  plans: "Plans",
  postureStudio: "Posture Studio",
  reception: "Reception",
  replayAlignment: "Replay Alignment",
  reports: "Reports",
  roninsRun: "Ronin's Run",
  salesReport: "Sales Report",
  studioLibrary: "Studio Library",
  tasks: "Tasks",
  teamMembers: "Team Members",
};

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) => {
    if (key === "badgeWaiting") return `${values?.count ?? ""} waiting`;
    if (key === "askPlatform") return `Ask ${values?.platformName ?? ""}`;
    return labels[key] ?? key;
  },
}));

describe("SidebarNavigation AI guardrails", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useMutationMock.mockReturnValue(vi.fn());
    useQueryMock.mockImplementation((queryRef: unknown) => (
      queryRef === "users:getMe" ? { role: "SUPER_ADMIN" } : undefined
    ));
  });

  // One item for every AI screen: the pages, Tools and Tool servers among them, are in the AI section's own menu
  // down the left (wiki-sonae-catch-up-plan-2026-11-21.md, S0).
  it("renders Artificial Intelligence as one link and keeps AI pages out of the sidebar", () => {
    vi.mocked(usePathname).mockReturnValue("/admin/ai/usage/costs");

    render(<SidebarNavigation />);

    const ai = screen.getByRole("link", { name: "Artificial Intelligence" });
    expect(ai).toHaveAttribute("href", "/admin/ai");
    expect(ai.querySelector("div.absolute")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Artificial Intelligence" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Manage Global AI" })).not.toBeInTheDocument();
    const hrefs = screen.getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(hrefs).not.toContain("/admin/ai/tools");
    expect(hrefs).not.toContain("/admin/ai/tool-servers");
    expect(screen.queryByRole("link", { name: "Manage AI" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Chat Logs" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Rules" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "System Prompt" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Global Knowledge" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Models" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Connectors" })).not.toBeInTheDocument();
  });

  it("does not show the global skill center in the Agents sidebar menu", () => {
    vi.mocked(usePathname).mockReturnValue("/admin/agents");

    render(<SidebarNavigation />);

    expect(screen.getByRole("button", { name: "Agents" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Manage Agents" })).toHaveAttribute("href", "/admin/agents");
    expect(screen.queryByRole("link", { name: "Agent Skills" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Workflow Logs" })).not.toBeInTheDocument();
  });

  it("shows health in Maintenance instead of Agents", () => {
    vi.mocked(usePathname).mockReturnValue("/admin/health");

    render(<SidebarNavigation />);

    expect(screen.getByRole("button", { name: "Maintenance" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Health" })).toHaveAttribute("href", "/admin/health");
    expect(screen.getByRole("button", { name: "Agents" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Manage Agents" })).not.toBeInTheDocument();
  });

  it("lists Wiki check-ups under Health in Maintenance, and lights only the page open", () => {
    vi.mocked(usePathname).mockReturnValue("/admin/health/wikis");

    render(<SidebarNavigation />);

    const wikis = screen.getByRole("link", { name: "Wiki check-ups" });
    expect(wikis).toHaveAttribute("href", "/admin/health/wikis");
    // The lit background sits behind the open page's own line only.
    expect(wikis.querySelector("div.absolute")).not.toBeNull();
    expect(screen.getByRole("link", { name: "Health" }).querySelector("div.absolute")).toBeNull();
  });

  it("does not reopen the global AI submenu while viewing company AI pages", () => {
    vi.mocked(usePathname).mockReturnValue("/admin/companies/company123/ai/chat-logs");

    render(<SidebarNavigation />);

    const ai = screen.getByRole("link", { name: "Artificial Intelligence" });
    expect(ai.querySelector("div.absolute")).toBeNull();
    expect(screen.queryByRole("link", { name: "Manage Global AI" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Manage AI" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Running Costs" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Chat Logs" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "System Prompt" })).not.toBeInTheDocument();
  });

  /**
   * A run parked on an approval waits indefinitely, and until this badge existed
   * nothing on the platform said so: the only other mention was a health
   * tile that stays at zero for the first thirty minutes.
   */
  it("shows a count on Agent Approvals when runs are waiting", () => {
    vi.mocked(usePathname).mockReturnValue("/admin/governance");
    useQueryMock.mockImplementation((queryRef: unknown) => {
      if (queryRef === "users:getMe") return { role: "SUPER_ADMIN" };
      if (queryRef === "agentRunApprovals:getPendingApprovalCount") return { count: 3, atLimit: false };
      return undefined;
    });

    render(<SidebarNavigation />);

    const link = screen.getByRole("link", { name: /Approvals/ });
    expect(link).toHaveAttribute("href", "/admin/governance/approvals");
    expect(link).toHaveTextContent("3");
    expect(screen.getByLabelText("3 waiting")).toBeInTheDocument();
  });

  it("hides the count when nothing is waiting", () => {
    vi.mocked(usePathname).mockReturnValue("/admin/governance");
    useQueryMock.mockImplementation((queryRef: unknown) => {
      if (queryRef === "users:getMe") return { role: "SUPER_ADMIN" };
      if (queryRef === "agentRunApprovals:getPendingApprovalCount") return { count: 0, atLimit: false };
      return undefined;
    });

    render(<SidebarNavigation />);

    // A badge that is always there stops being read.
    expect(screen.getByRole("link", { name: /Approvals/ })).not.toHaveTextContent("0");
    expect(screen.queryByLabelText(/waiting/)).not.toBeInTheDocument();
  });

  it("marks the count as approximate once the counting limit is reached", () => {
    vi.mocked(usePathname).mockReturnValue("/admin/governance");
    useQueryMock.mockImplementation((queryRef: unknown) => {
      if (queryRef === "users:getMe") return { role: "SUPER_ADMIN" };
      if (queryRef === "agentRunApprovals:getPendingApprovalCount") return { count: 99, atLimit: true };
      return undefined;
    });

    render(<SidebarNavigation />);

    // Counting cannot be indexed away, so the badge says it stopped counting
    // rather than claiming a precise 99.
    expect(screen.getByLabelText("99+ waiting")).toBeInTheDocument();
  });

  it("does not ask for the count as a company admin, who cannot reach the queue", () => {
    vi.mocked(usePathname).mockReturnValue("/admin/agents");
    useQueryMock.mockImplementation((queryRef: unknown) => (
      queryRef === "users:getMe" ? { role: "ADMIN" } : undefined
    ));

    render(<SidebarNavigation />);

    // The query is super-admin only. Asking anyway would throw on every admin
    // page load for a company admin.
    const countCalls = useQueryMock.mock.calls.filter(([ref]) => ref === "agentRunApprovals:getPendingApprovalCount");
    expect(countCalls.every(([, args]) => args === "skip")).toBe(true);
    expect(screen.queryByRole("link", { name: /Approvals/ })).not.toBeInTheDocument();
  });

});

/**
 * An auditor exists to read the governance surfaces and nothing else. Offering
 * links that bounce them straight back would be worse than offering none.
 */
describe("SidebarNavigation auditor reach", () => {
  const renderAsAuditor = (pathname: string) => {
    vi.mocked(usePathname).mockReturnValue(pathname);
    useQueryMock.mockImplementation((queryRef: unknown) => {
      if (queryRef === "users:getMe") return { role: "AUDITOR" };
      return undefined;
    });
    render(<SidebarNavigation />);
  };

  it("offers Governance and none of the other admin sections", () => {
    renderAsAuditor("/admin/governance");

    expect(screen.getByRole("link", { name: /AI Register/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Manage Companies/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /System Settings/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Manage Agents/ })).not.toBeInTheDocument();
  });

  it("does not offer the admin dashboard, which it cannot open", () => {
    renderAsAuditor("/admin/governance");

    expect(screen.queryByRole("link", { name: "Dashboard" })).not.toBeInTheDocument();
  });
});

/**
 * The sidebar mounts for the whole dashboard route group, including the moment
 * after sign-out when the token has cleared but the tree has not unmounted. Its
 * guarded queries have to be skipped until there is a caller to answer for, or
 * the server is asked a question it can only refuse.
 *
 * The workspace-modules query was the one that did not, and because the section
 * renders inside an error boundary the throw left no visible trace — only a
 * failed query in the Convex logs on every sign-out.
 */
describe("SidebarNavigation guarded queries", () => {
  const workspaceModulesCall = () =>
    useQueryMock.mock.calls.find((call) => call[0] === "companies:getMyWorkspaceModules");

  beforeEach(() => {
    vi.clearAllMocks();
    useMutationMock.mockReturnValue(vi.fn());
    vi.mocked(usePathname).mockReturnValue("/app");
  });

  it("skips the workspace modules query when nobody is signed in", () => {
    useQueryMock.mockImplementation((queryRef: unknown) => (
      queryRef === "users:getMe" ? null : undefined
    ));

    render(<SidebarNavigation />);

    expect(workspaceModulesCall()).toEqual(["companies:getMyWorkspaceModules", "skip"]);
  });

  // Undefined, not null: `getMe` has not answered yet. Still no identity to
  // query with.
  it("skips it while the current user is still loading", () => {
    useQueryMock.mockReturnValue(undefined);

    render(<SidebarNavigation />);

    expect(workspaceModulesCall()).toEqual(["companies:getMyWorkspaceModules", "skip"]);
  });

  it("asks once there is a signed-in user", () => {
    useQueryMock.mockImplementation((queryRef: unknown) => (
      queryRef === "users:getMe" ? { role: "USER" } : undefined
    ));

    render(<SidebarNavigation />);

    expect(workspaceModulesCall()).toEqual(["companies:getMyWorkspaceModules", {}]);
  });
});



describe("Billing navigation belongs to the correct frontend", () => {
  beforeEach(() => { vi.clearAllMocks(); useMutationMock.mockReturnValue(vi.fn()); });
  it("gives company admins a direct Billing link in the user frontend", () => {
    vi.mocked(usePathname).mockReturnValue("/app/settings/billing");
    useQueryMock.mockImplementation(ref => ref === "users:getMe" ? { role: "ADMIN", companyId: "company" } : undefined);
    render(<SidebarNavigation />);
    expect(screen.getByRole("link", { name: "Billing" })).toHaveAttribute("href", "/app/settings/billing");
    expect(document.querySelector('a[href^="/admin"]')).toBeNull();
  });
  it("gives super admins their private oversight link", () => {
    vi.mocked(usePathname).mockReturnValue("/admin/settings/billing");
    useQueryMock.mockImplementation(ref => ref === "users:getMe" ? { role: "SUPER_ADMIN" } : undefined);
    render(<SidebarNavigation />);
    expect(screen.getByRole("link", { name: "Billing" })).toHaveAttribute("href", "/admin/settings/billing");
  });
  it.each(["USER", "READ_ONLY", "AUDITOR"])("does not expose Billing to %s", role => {
    vi.mocked(usePathname).mockReturnValue(role === "USER" ? "/app" : "/admin/settings");
    useQueryMock.mockImplementation(ref => ref === "users:getMe" ? { role } : undefined);
    render(<SidebarNavigation />);
    expect(screen.queryByRole("link", { name: "Billing" })).not.toBeInTheDocument();
  });
});

/**
 * Visibility holds Websites and, since 2026-10-04, Keyword research
 * (docs/plans/active/keyword-research-plan.md): each sub-item is lit on its
 * own pages only, and Visibility opens on either.
 */
describe("Visibility's menu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useMutationMock.mockReturnValue(vi.fn());
    useQueryMock.mockImplementation((ref: unknown) => {
      if (ref === "users:getMe") return { role: "USER", companyId: "company" };
      // Every menu feature on, as the server answers for a company with none switched off.
      if (ref === "companies:getMyWorkspaceModules") return { companyName: "Acme", enabledModules: [...MENU_FEATURE_KEYS] };
      return undefined;
    });
  });

  it("lists Keyword research after Websites, lit on its own pages and Websites not", () => {
    vi.mocked(usePathname).mockReturnValue("/app/keyword-research/lookup_1/results");
    render(<SidebarNavigation />);

    const websites = screen.getByRole("link", { name: "yourSites" });
    const research = screen.getByRole("link", { name: "keywordResearch" });
    expect(research).toHaveAttribute("href", "/app/keyword-research");
    expect(websites.compareDocumentPosition(research) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(research.className).toContain(NAV_ACTIVE_TEXT);
    expect(websites.className).not.toContain(NAV_ACTIVE_TEXT);
  });

  it("keeps the approved order: Insights then Visibility under Ask Hakken, Hakken tasks after Reading room (menu-names-plan.md)", () => {
    vi.mocked(usePathname).mockReturnValue("/app");
    render(<SidebarNavigation />);

    // Insights is back between Ask Hakken and Visibility, where it sat until it was taken out on 4 December 2026.
    const order: (string | RegExp)[] = ["Dashboard", /^Ask /, "insights", "sites", "searchConsole", "googleAnalytics", "learn", "hakkenTasks", "usage"];
    const items = order.map((label) => screen.getAllByText(label)[0]);
    items.slice(1).forEach((item, index) => {
      expect(items[index].compareDocumentPosition(item) & Node.DOCUMENT_POSITION_FOLLOWING, `${order[index]} before ${order[index + 1]}`).toBeTruthy();
    });
  });

  it("keeps Websites lit on a website's pages, and Keyword research not", () => {
    vi.mocked(usePathname).mockReturnValue("/app/sites/site_1");
    render(<SidebarNavigation />);

    expect(screen.getByRole("link", { name: "yourSites" }).className).toContain(NAV_ACTIVE_TEXT);
    expect(screen.getByRole("link", { name: "keywordResearch" }).className).not.toContain(NAV_ACTIVE_TEXT);
  });
});

/**
 * Insights is back under Ask Hakken, opening to Topical Authority (the Topics canvas; Anthony, 6 December 2026:
 * "insights needs a sub menu called Topical Authority as we are going to be adding more pages"), while the company
 * has it.
 */
describe("Insights' menu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useMutationMock.mockReturnValue(vi.fn());
    useQueryMock.mockImplementation((ref: unknown) => {
      if (ref === "users:getMe") return { role: "USER", companyId: "company" };
      if (ref === "companies:getMyWorkspaceModules") return { companyName: "Acme", enabledModules: [...MENU_FEATURE_KEYS] };
      return undefined;
    });
  });

  it("sits straight under Ask Hakken and opens to Topical Authority, lit on its pages", () => {
    vi.mocked(usePathname).mockReturnValue("/app/insights/site_1/topics/web-design-agency");
    render(<SidebarNavigation />);

    const ask = screen.getAllByText(/^Ask /)[0];
    const insights = screen.getByText("insights");
    const sites = screen.getAllByText("sites")[0];
    expect(ask.compareDocumentPosition(insights) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(insights.compareDocumentPosition(sites) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const topical = screen.getByRole("link", { name: "topicalAuthority" });
    expect(topical).toHaveAttribute("href", "/app/insights/topics");
    expect(topical.className).toContain(NAV_ACTIVE_TEXT);
    expect(screen.getByRole("link", { name: "Reports" }).className).not.toContain(NAV_ACTIVE_TEXT);
  });

  // Reports first, above Topical Authority (insights-seo-report-plan-2026-12-07.md, R9), lit on a report.
  it("opens to Reports first, lit on a website's reports", () => {
    vi.mocked(usePathname).mockReturnValue("/app/insights/site_1/reports/report_1");
    render(<SidebarNavigation />);

    const reports = screen.getByRole("link", { name: "Reports" });
    const topical = screen.getByRole("link", { name: "topicalAuthority" });
    expect(reports).toHaveAttribute("href", "/app/insights/reports");
    expect(reports.compareDocumentPosition(topical) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(reports.className).toContain(NAV_ACTIVE_TEXT);
    expect(topical.className).not.toContain(NAV_ACTIVE_TEXT);
  });

  // Topical Maps second (Anthony, 10 December 2026: "make this the second menu option"), lit on any of its pages.
  it("puts Topical Maps second, lit on a website's map", () => {
    vi.mocked(usePathname).mockReturnValue("/app/insights/site_1/topical-maps/topic/mobile-apps");
    render(<SidebarNavigation />);

    const reports = screen.getByRole("link", { name: "Reports" });
    const maps = screen.getByRole("link", { name: "topicalMaps" });
    const topical = screen.getByRole("link", { name: "topicalAuthority" });
    expect(maps).toHaveAttribute("href", "/app/insights/topical-maps");
    expect(reports.compareDocumentPosition(maps) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(maps.compareDocumentPosition(topical) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(maps.className).toContain(NAV_ACTIVE_TEXT);
    expect(topical.className).not.toContain(NAV_ACTIVE_TEXT);
    expect(reports.className).not.toContain(NAV_ACTIVE_TEXT);
  });

  it("stays out of the menu while insights is switched off for the company", () => {
    useQueryMock.mockImplementation((ref: unknown) => {
      if (ref === "users:getMe") return { role: "USER", companyId: "company" };
      if (ref === "companies:getMyWorkspaceModules") return { companyName: "Acme", enabledModules: MENU_FEATURE_KEYS.filter((key) => key !== "insights") };
      return undefined;
    });
    vi.mocked(usePathname).mockReturnValue("/app");
    render(<SidebarNavigation />);

    expect(screen.queryByText("insights")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "topicalAuthority" })).not.toBeInTheDocument();
  });
});

/**
 * A menu feature switched off, for everyone or for the company, leaves the menu
 * (docs/plans/active/features-switches-plan-2026-11-21.md, FS7). The four that
 * are always on stay whatever the answer says.
 */
describe("menu features switched off", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useMutationMock.mockReturnValue(vi.fn());
  });

  it("leaves out the sections that are off, and keeps the four that are always on", () => {
    const on = MENU_FEATURE_KEYS.filter((key) => key !== MENU_FEATURES.bingWebmaster && key !== MENU_FEATURES.clarity);
    useQueryMock.mockImplementation((ref: unknown) => {
      if (ref === "users:getMe") return { role: "USER", companyId: "company" };
      if (ref === "companies:getMyWorkspaceModules") return { companyName: "Acme", enabledModules: on };
      return undefined;
    });
    vi.mocked(usePathname).mockReturnValue("/app");
    render(<SidebarNavigation />);

    expect(screen.queryByText("bingWebmaster")).not.toBeInTheDocument();
    expect(screen.queryByText("clarity")).not.toBeInTheDocument();
    for (const label of ["searchConsole", "googleAnalytics", "sites", "hakkenTasks", "learn", "usage"]) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
  });

  it("shows none of the seven while the answer is on its way", () => {
    useQueryMock.mockImplementation((ref: unknown) => (ref === "users:getMe" ? { role: "USER", companyId: "company" } : undefined));
    vi.mocked(usePathname).mockReturnValue("/app");
    render(<SidebarNavigation />);

    for (const label of ["sites", "generativeSearch", "searchConsole", "bingWebmaster", "googleAnalytics", "clarity", "hakkenTasks"]) {
      expect(screen.queryByText(label)).not.toBeInTheDocument();
    }
    expect(screen.getByText("usage")).toBeInTheDocument();
  });
});
