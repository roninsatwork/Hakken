import React from "react";
import fs from "node:fs";
import path from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { usePathname } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_COMPANY_MODULE_KEYS, MENU_FEATURE_KEYS } from "@/convex/utils/coreModules";
import SidebarNavigation from "./SidebarNavigation";

/**
 * Characterisation of the sidebar as it renders today.
 *
 * This exists to make a refactor safe rather than to specify behaviour: it
 * records the exact navigation each role sees, so restructuring the component
 * cannot silently drop, rename or re-link an item. If a snapshot changes, that
 * is either an intentional navigation change (update it, and say so) or a
 * regression.
 *
 * The sibling `SidebarNavigation.test.tsx` holds the intentional rules —
 * which items must *not* appear where. This file is deliberately dumber and
 * broader.
 */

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
    companies: { getCompanyById: "companies:getCompanyById", getMyWorkspaceModules: "companies:getMyWorkspaceModules" },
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
        const MotionComponent = React.forwardRef<
          HTMLElement,
          React.HTMLAttributes<HTMLElement> & { layoutId?: string; transition?: unknown }
        >(({ children, ...props }, ref) => {
          const domProps = { ...props };
          delete domProps.layoutId;
          delete domProps.transition;
          return React.createElement(tag, { ...domProps, ref }, children);
        });
        MotionComponent.displayName = `MotionMock(${tag})`;
        return MotionComponent;
      },
    },
  ),
}));

// Translation keys pass through as themselves, so a renamed key shows up in the
// snapshot instead of silently resolving to a different string.
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

/**
 * Capture every navigation entry reachable for the current role.
 *
 * Sections are toggles, so clicking each one in a single pass closes as many as
 * it opens. Instead this accumulates the union across several passes: whatever
 * a section reveals is recorded the moment it is open, and later toggling it
 * shut cannot remove it from the record.
 */
function captureAllReachableNavigation() {
  const links = new Set<string>();
  const sections = new Set<string>();

  const record = () => {
    for (const link of screen.queryAllByRole("link")) {
      links.add(`${link.textContent?.trim()} -> ${link.getAttribute("href")}`);
    }
    for (const button of screen.queryAllByRole("button")) {
      const label = button.textContent?.trim();
      if (label) sections.add(label);
    }
  };

  record();

  // Re-query by accessible name before each click: React replaces nodes on
  // re-render, so element references captured up front go stale and clicking
  // them does nothing. Several passes, because opening a section can reveal
  // further toggles.
  for (let pass = 0; pass < 3; pass += 1) {
    const names = [
      ...new Set(
        screen
          .queryAllByRole("button")
          .map((button) => button.textContent?.trim())
          .filter((name): name is string => Boolean(name)),
      ),
    ];

    for (const name of names) {
      const button = screen
        .queryAllByRole("button")
        .find((candidate) => candidate.textContent?.trim() === name);
      if (!button) continue;
      fireEvent.click(button);
      record();
    }
  }

  return { sections: [...sections].sort(), links: [...links].sort() };
}

/** Generated product links are checked against the explicit registry, while
 * the snapshots continue to cover every framework link and section. */
function frameworkNavigation(navigation: ReturnType<typeof captureAllReachableNavigation>, role: string) {
  const registryPath = path.join(process.cwd(), "product.entities.json");
  const entities: { table: string; route: string }[] = fs.existsSync(registryPath)
    ? JSON.parse(fs.readFileSync(registryPath, "utf8")).entities : [];
  const expected = entities.map(entity => `${entity.table} -> /admin/${entity.route}`);
  const actual = navigation.links.filter(link => expected.includes(link));
  const allowed = ["ADMIN", "SUPER_ADMIN", "READ_ONLY"].includes(role);
  expect(actual.sort()).toEqual(allowed ? expected.sort() : []);
  return { ...navigation, links: navigation.links.filter(link => !expected.includes(link)) };
}

function renderFor(role: string, pathname: string, me: Record<string, unknown> = {}) {
  useQueryMock.mockImplementation((queryRef: unknown) => {
    if (queryRef === "users:getMe") return { role, ...me };
    // A workspace with everything, which is what the migration makes of every
    // company that existed before capabilities could be withheld — so these
    // snapshots keep proving the navigation is unchanged for a full workspace.
    // The menu features are on unless switched off (features-switches-plan-2026-11-21.md),
    // so the server's answer carries all seven.
    if (queryRef === "companies:getMyWorkspaceModules") {
      return { companyName: "Acme", enabledModules: [...DEFAULT_COMPANY_MODULE_KEYS, ...MENU_FEATURE_KEYS] };
    }
    return undefined;
  });
  vi.mocked(usePathname).mockReturnValue(pathname);
  render(<SidebarNavigation />);
  return captureAllReachableNavigation();
}

describe("sidebar navigation characterisation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useMutationMock.mockReturnValue(vi.fn());
  });

  it("super admin navigation is unchanged", () => {
    expect(frameworkNavigation(renderFor("SUPER_ADMIN", "/admin"), "SUPER_ADMIN")).toMatchSnapshot();
  });

  it("company admin navigation is unchanged", () => {
    expect(frameworkNavigation(renderFor("ADMIN", "/app"), "ADMIN")).toMatchSnapshot();
  });

  it("standard user navigation is unchanged", () => {
    expect(frameworkNavigation(renderFor("USER", "/app"), "USER")).toMatchSnapshot();
  });

  // Everyone sees Settings → Your websites (Anthony, 5 December 2026: "i want all users to be able to see this"), a
  // super admin too in a company's workspace, where he once found no Settings at all. Its other pages stay the admin's.
  // Settings' one page for anyone but the company's admin, so Settings opens it with no drop-down (Anthony, 5 December
  // 2026: "why do we have a drop down for only one menu item").
  it("a super admin in a company's workspace sees Settings, which opens Your websites", () => {
    const { links } = renderFor("SUPER_ADMIN", "/app", { impersonatingCompanyId: "company_1" });
    expect(links).toContain("organization -> /app/settings/websites");
    expect(links).not.toContain("yourWebsites -> /app/settings/websites");
    expect(links).not.toContain("teamMembers -> /app/settings/team");
  });

  // Snapshot updated 2026-08-18, on purpose: capability sections (Tasks,
  // Calls, Reception, Reports, Properties, workspace Governance) now wait for
  // the workspace's module list, so a signed-out render no longer offers
  // links that would only bounce. The signed-in snapshots above are untouched.
  // Updated again 2026-11-21 for the same reason: the seven menu features
  // (features-switches-plan-2026-11-21.md) wait for the list too, so a
  // signed-out render offers only Dashboard, Ask Hakken, Reading room and Usage.
  it("signed-out navigation is unchanged", () => {
    useQueryMock.mockImplementation(() => undefined);
    vi.mocked(usePathname).mockReturnValue("/app");
    render(<SidebarNavigation />);
    expect(captureAllReachableNavigation()).toMatchSnapshot();
  });
});
