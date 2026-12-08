"use client";

import { Component, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  // template:remove:start arcade
  // template:remove:end
  ChevronDown,
  Sidebar,
} from "lucide-react";
import { cn } from "@/src/ui/lib/utils";
import { NAV_ACTIVE_PILL, NAV_ACTIVE_TEXT, NAV_IDLE_TEXT } from "./navStyles";
import { isLearnPath } from "./learnPaths";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useUI } from "@/src/context/UIContext";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import { useTheme } from "next-themes";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useTranslations } from "next-intl";
// CORE_MODULES is base-platform (used by the workspace switchboard below,
// outside any fence); it sat inside the salesData fence until the first
// strip build failed on it, 2026-08-19.
import { AdminNavTree, UserNavTree } from "./SidebarNavTrees";

interface NavItemProps {
  icon: React.ElementType<{ className?: string }>;
  label: string;
  isActive?: boolean;
  hasChildren?: boolean;
  isOpen?: boolean;
  onToggle?: () => void;
  onClick?: () => void;
  children?: React.ReactNode;
  href?: string;
}

export function SubNavItem({ label, isActive, onClick, href, badge, badgeAtLimit }: { label: string, isActive: boolean, onClick: () => void, href?: string, badge?: number, badgeAtLimit?: boolean }) {
  const t = useTranslations('sidebar');
  // Absent at zero rather than a grey "0". A badge that is always there stops
  // being read, and the whole point of this one is that it means something.
  const showBadge = typeof badge === "number" && badge > 0;

  const content = (
    <>
      {isActive && (
        <motion.div
          layoutId="active-pill"
          className={cn("absolute inset-0 rounded-[8px] z-0", NAV_ACTIVE_PILL)}
          transition={{ type: "spring", stiffness: 350, damping: 30 }}
        />
      )}
      <span className="relative z-10 flex items-center justify-between gap-2">
        <span className="truncate">{label}</span>
        {showBadge && (
          <span
            aria-label={t('badgeWaiting', { count: `${badge}${badgeAtLimit ? "+" : ""}` })}
            className="shrink-0 min-w-[18px] px-1.5 py-0.5 rounded-full bg-[#f59e0b]/20 border border-[#f59e0b]/30 text-[#f59e0b] text-[10px] font-semibold leading-none text-center tabular-nums"
          >
            {badge}{badgeAtLimit ? "+" : ""}
          </span>
        )}
      </span>
    </>
  );

  const className = cn(
    "py-1.5 px-3 rounded-[8px] text-[13px] tracking-wide transition-all relative group text-left block w-full",
    isActive ? NAV_ACTIVE_TEXT : NAV_IDLE_TEXT
  );

  if (href) {
    return (
      <Link href={href} onClick={onClick} className={className}>
        {content}
      </Link>
    );
  }

  return (
    // Raw on purpose: a nav row twin of the Link above — its recipe arrives
    // via `className`, so no one Button variant can stand here.
    <button onClick={onClick} className={className}>
      {content}
    </button>
  );
}

export function NavItem({ icon: Icon, label, isActive, hasChildren, isOpen, onToggle, onClick, children, href }: NavItemProps) {
  const content = (
    <>
      {isActive && (
        <motion.div
          layoutId="active-pill"
          className={cn("absolute inset-0 rounded-[10px] z-0", NAV_ACTIVE_PILL)}
          transition={{ type: "spring", stiffness: 350, damping: 30 }}
        />
      )}
      <div className="flex items-center gap-3 relative z-10">
        <Icon className={cn("w-[18px] h-[18px]", isActive ? "text-foreground" : "text-secondary group-hover:text-foreground")} />
        <span>{label}</span>
      </div>
      {hasChildren && (
        <motion.div
          initial={false}
          animate={{ rotate: isOpen ? 180 : 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 20 }}
          className="relative z-10"
        >
          <ChevronDown className={cn("w-3.5 h-3.5", isActive ? "text-foreground" : "text-muted")} />
        </motion.div>
      )}
    </>
  );

  const className = cn(
    "flex items-center justify-between w-full px-3 py-[7px] rounded-[10px] text-[13px] font-medium transition-all group relative",
    isActive
      ? "text-foreground"
      : "text-secondary py-[11px] hover:text-foreground hover:bg-hover/50"
  );

  const renderClickable = () => {
    if (href && !hasChildren) {
      return (
        <Link href={href} onClick={onClick} className={className}>
          {content}
        </Link>
      );
    }
    return (
      // Raw on purpose: same nav-row pattern as SubNavItem above.
      <button onClick={hasChildren ? (onToggle || onClick) : onClick} className={className}>
        {content}
      </button>
    );
  };

  return (
    <div className="flex flex-col mb-0.5 relative">
      {renderClickable()}


      <AnimatePresence initial={false}>
        {hasChildren && isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 25 }}
            className="overflow-hidden"
          >
            <div className="pl-6 pr-1 py-1 flex flex-col gap-0.5 mt-1 ml-4 border-l border-border-dim/30">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * Keeps one optional nav entry from taking the dashboard down with it.
 *
 * Convex's `useQuery` throws during render when its function is missing or
 * errors — and a throw inside the sidebar propagates to `DashboardLayout`,
 * which white-screens the whole app for every user, including the ones whose
 * workspace does not have the module at all. That is exactly what happened
 * when the sales-data query was called before the backend had been deployed.
 *
 * A navigation entry is not worth a broken dashboard. A section that cannot
 * establish whether it applies simply does not draw itself; the routes behind
 * it still enforce their own access, so hiding it costs nothing but a link.
 */
export class OptionalNavSection extends Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    // Logged rather than swallowed: the section vanishing should be
    // diagnosable, not mysterious.
    console.error("Optional navigation section failed to render", error);
  }

  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}


/**
 * The system settings screens, as opposed to the other things that live under
 * `/admin/settings/`.
 *
 * Plans, API Keys, Analytics and Scripts are sibling routes with their own
 * sidebar entries, so "System Settings" cannot simply claim the whole path.
 * It used to match `/admin/settings` exactly, which stopped working when the
 * one tabbed page became a route per section.
 */
const SYSTEM_SETTINGS_SECTIONS = ['identity', 'security', 'white-label', 'options', 'limits', 'classification', 'features'];

export function isSystemSettingsRoute(pathname: string) {
  if (pathname === '/admin/settings') return true;
  return SYSTEM_SETTINGS_SECTIONS.some((section) => (
    pathname === `/admin/settings/${section}` || pathname.startsWith(`/admin/settings/${section}/`)
  ));
}


function getActiveItemFromPathname(pathname: string) {
  if (pathname === '/admin') return 'Admin Dashboard';
  if (pathname.startsWith('/admin/health')) return 'Health';
  if (pathname.startsWith('/admin/companies')) return 'Companies';
  if (pathname.startsWith('/admin/directory')) return 'All Users';
  if (pathname.startsWith('/admin/super-admins')) return 'System Admins';
  if (pathname === '/admin/users/invite') return 'Invitations';
  if (pathname.startsWith('/admin/users')) return 'Manage Users';
  if (pathname.startsWith('/admin/ai/tool-servers')) return 'Tool Servers';
  if (pathname.startsWith('/admin/ai/tools')) return 'Tools';
  if (pathname.startsWith('/admin/ai')) return 'Artificial Intelligence';
  if (pathname.startsWith('/admin/governance')) return 'Governance';
  if (pathname.startsWith('/admin/content')) return 'Content';
  if (pathname.startsWith('/app/governance')) return 'Workspace Governance';
  if (pathname.startsWith('/admin/agents')) return 'Manage Agents';
  if (pathname.startsWith('/admin/auth-diagnostics')) return 'Auth Diagnostics';
  if (pathname.startsWith('/admin/workflows/schedules')) return 'Schedules';
  if (pathname.startsWith('/admin/workflows/executions')) return 'Workflow Runs';
  if (pathname === '/admin/workflows') return 'Manage Workflows';
  if (pathname.startsWith('/admin/settings/scripts')) return 'Scripts';
  if (pathname.startsWith('/admin/settings/api-keys')) return 'API Keys';
  if (pathname.startsWith('/admin/settings/plans')) return 'Plans';
  if (pathname.startsWith('/admin/settings/billing')) return 'PlatformBilling';
  if (pathname === '/admin/settings/analytics') return 'Analytics';
  if (isSystemSettingsRoute(pathname)) return 'System Settings';
  if (pathname === '/app') return 'Dashboard';
  if (pathname.startsWith('/app/assistant')) return 'Assistant';
  if (pathname.startsWith('/app/tasks')) return 'Tasks';
  if (pathname.startsWith('/app/calls')) return 'Calls';
  if (pathname.startsWith('/app/sites') || pathname.startsWith('/app/keyword-research')) return 'Sites';
  if (pathname.startsWith('/app/insights')) return 'Insights';
  if (pathname.startsWith('/app/generative-search')) return 'GenerativeSearch';
  if (pathname.startsWith('/app/search-console')) return 'Search Console';
  if (pathname.startsWith('/app/bing-webmaster')) return 'BingWebmaster';
  if (pathname.startsWith('/app/analytics')) return 'GoogleAnalytics';
  if (isLearnPath(pathname)) return 'Learn';
  if (pathname.startsWith('/app/reception')) return 'Reception';
  if (pathname.startsWith('/app/profile')) return 'Profile';
  if (pathname === '/app/settings') return 'Organization Dashboard';
  if (pathname.startsWith('/app/settings/billing')) return 'Billing';
  if (pathname.startsWith('/app/settings/team')) return 'Organization Team';
  if (pathname.startsWith('/app/settings/websites')) return 'OrganizationWebsites';
  if (pathname.startsWith('/app/settings/auth-diagnostics')) return 'Auth Diagnostics';
  if (pathname.startsWith('/app/agents')) return 'Agents';
  // template:remove:start arcade
  if (pathname.startsWith('/app/arcade/ronins-run-3d')) return 'RoninsRun3D';
  if (pathname.startsWith('/app/arcade/ronins-run')) return 'RoninsRun';
  // template:remove:end
  if (pathname.startsWith('/app/ai/rules')) return 'AIRules';
  return pathname.startsWith('/admin') ? 'Admin Dashboard' : '';
}

function getDefaultOpenSections(pathname: string): Record<string, boolean> {
  const isAgentsActive = pathname.startsWith('/admin/agents') || pathname.startsWith('/admin/workflows');

  return {
    workspace: true,
    governance: pathname.startsWith('/admin/governance'),
    workspaceGovernance: pathname.startsWith('/app/governance'),
    sites: pathname.startsWith('/app/sites') || pathname.startsWith('/app/keyword-research'),
    insights: pathname.startsWith('/app/insights'),
    content: pathname.startsWith('/admin/content'),
    businessHub: false,
    clients: false,
    companies: pathname.startsWith('/admin/companies'),
    superAdmins: pathname.startsWith('/admin/super-admins'),
    ai: pathname.startsWith('/admin/ai'),
    agents: isAgentsActive,
    workflows: false,
    users: false,
    settings: pathname.startsWith('/admin/settings') &&
      !pathname.startsWith('/admin/settings/scripts'),
    maintenance: pathname.startsWith('/admin/health') ||
      pathname.startsWith('/admin/settings/scripts') ||
      pathname.startsWith('/admin/auth-diagnostics'),
    organization: false,
    // template:remove:start arcade
    arcade: pathname.startsWith('/app/arcade'),
    // template:remove:end
  };
}

export default function SidebarNavigation() {
  const t = useTranslations('sidebar');
  const tc = useTranslations('common');
  const pathname = usePathname();
  const { isSidebarOpen, setIsSidebarOpen } = useUI();
  const settings = useSystemSettings();
  const { theme, systemTheme } = useTheme();

  const currentTheme = theme === "system" ? systemTheme : theme;
  const activeLogo = currentTheme === "dark" && settings.logoUrlDark
    ? settings.logoUrlDark
    : settings.logoUrlLight;

  const isAdmin = pathname.startsWith('/admin');

  const user = useQuery(api.users.getMe);
  const isSuperAdmin = user?.role === "SUPER_ADMIN";

  /**
   * Whether this workspace holds a capability. The same source the section
   * layouts and the server checks read, so the menu, the URL and the data
   * cannot disagree. `undefined` while loading reads as "not yet", the way
   * the Sales Data section has always behaved — a link that appears when the
   * answer lands, never one that flashes at a workspace that does not get it.
   * Skipped while signed out for the same reason the Sales Data item skips:
   * asking the server a question it cannot answer logs a failure per sign-out.
   */
  const workspaceModules = useQuery(
    api.companies.getMyWorkspaceModules,
    user ? {} : "skip"
  );
  const hasCapability = (key: string) =>
    Boolean(workspaceModules?.enabledModules?.includes(key));
  /**
   * Whether the admin menu shows its sections.
   *
   * Every section below was gated on being a super admin, because until the
   * oversight roles existed nobody else could open the admin area at all. A
   * read-only account now can, and a menu offering it only "Dashboard" would
   * make the rest of the section unreachable — visible in principle, and
   * impossible to get to.
   *
   * Deliberately not used for impersonation, which is a write.
   */
  const canSeeAdminSections = isSuperAdmin || user?.role === "READ_ONLY";
  /**
   * An auditor reaches Governance and nothing else, so the menu shows Governance
   * and nothing else. Offering links that bounce them back here would be worse
   * than offering none.
   */
  const isAuditor = user?.role === "AUDITOR";
  const router = useRouter();
  const impersonateCompany = useMutation(api.users.impersonateCompany);
  const impersonatedCompany = useQuery(
    api.companies.getCompanyById,
    user?.impersonatingCompanyId ? { id: user.impersonatingCompanyId } : "skip"
  );
  // A run parked on an approval waits indefinitely and nothing else on the
  // platform says so: the only other mention is a health tile that stays
  // at zero for the first thirty minutes. Skipped unless this is an admin area
  // super admin, because the query is super-admin only and the page is too.
  const pendingApprovals = useQuery(
    api.agentRunApprovals.getPendingApprovalCount,
    isAdmin && canSeeAdminSections ? {} : "skip"
  );
  // Same reasoning as the agent queue: a workflow halted on a Human Approval node
  // waits indefinitely, and until this badge nothing on the platform said so.
  const pendingWorkflowApprovals = useQuery(
    api.scheduler.getPendingWorkflowApprovalCount,
    isAdmin && canSeeAdminSections ? {} : "skip"
  );

  const handleExitImpersonation = async () => {
    await impersonateCompany({ companyId: undefined });
    router.push("/admin/companies");
  };

  const pathnameActiveItem = getActiveItemFromPathname(pathname);
  const [manualActiveItem, setActiveItem] = useState(pathnameActiveItem);
  const activeItem = pathnameActiveItem || manualActiveItem;
  const defaultOpenSections = getDefaultOpenSections(pathname);
  const [sectionOverrides, setSectionOverrides] = useState<Record<string, boolean>>({});
  const openSections = { ...defaultOpenSections, ...sectionOverrides };

  const toggleSection = (section: string) => {
    setSectionOverrides(prev => ({ ...prev, [section]: !openSections[section] }));
  };


  return (
    <AnimatePresence mode="wait">
      {isSidebarOpen && (
        <motion.aside
          initial={{ x: -240, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: -240, opacity: 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 30, mass: 1 }}
          className="fixed left-0 top-0 bottom-0 w-[240px] bg-sidebar border-r border-border-dim/50 flex flex-col z-50 shadow-2xl"
        >

          {/* Header Area */}
          <div className="flex items-center justify-between px-5 pt-8 pb-5">
            <Link href="/" className="flex items-center gap-3 group">
              {activeLogo ? (
                <Image src={activeLogo} alt={settings.platformName} width={128} height={32} unoptimized className="h-8 w-auto object-contain" />
              ) : (
                <div className="w-[30px] h-[30px] rounded-[8px] bg-card border border-border-dim flex items-center justify-center relative shadow-sm">
                  <div className="w-[18px] h-[18px] text-brand flex items-center justify-center">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-full h-full">
                      <path d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m0-12.728l.707.707m11.314 11.314l.707.707" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  </div>
                </div>
              )}
              {!activeLogo && (
                <span className="font-bold text-[18px] text-foreground tracking-tight group-hover:opacity-90 transition-opacity">
                  {settings.platformName}
                </span>
              )}
            </Link>
            {/* Raw on purpose: gains a border on hover — the `icon` variant is
                round and borderless, so mapping it would shift the corner. */}
            <button
              onClick={() => setIsSidebarOpen(false)}
              className="text-muted hover:text-foreground transition-colors border border-transparent hover:border-border-dim p-1.5 rounded-md"
            >
              <Sidebar className="w-[18px] h-[18px]" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar flex flex-col pt-6 pb-8 px-4 gap-6">

            <section>
              <div className="mb-3 px-3">
                <span className="text-[11px] font-mono tracking-[0.15em] text-muted uppercase">
                  {isAdmin ? t('admin') : t('navigation')}
                </span>
              </div>

              <nav>
                {isAdmin ? (
                  <AdminNavTree
                    activeItem={activeItem}
                    setActiveItem={setActiveItem}
                    openSections={openSections}
                    toggleSection={toggleSection}
                    isAuditor={isAuditor}
                    canSeeAdminSections={canSeeAdminSections}
                    canManageBilling={isSuperAdmin && !user?.impersonatingCompanyId}
                    pendingApprovals={pendingApprovals}
                    pendingWorkflowApprovals={pendingWorkflowApprovals}
                  />
                ) : (
                  <UserNavTree
                    activeItem={activeItem}
                    setActiveItem={setActiveItem}
                    openSections={openSections}
                    toggleSection={toggleSection}
                    isSuperAdmin={isSuperAdmin}
                    hasCapability={hasCapability}
                    user={user}
                  />
                )}
              </nav>
            </section>

            {user?.role === "SUPER_ADMIN" && user?.impersonatingCompanyId && (
              <div className="mt-auto border-t border-border-dim/30 pt-4 flex flex-col gap-3">
                <div className="p-3.5 rounded-[16px] bg-foreground/[0.02] border border-border-dim/50 flex flex-col gap-2.5">
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] font-mono tracking-widest text-secondary uppercase">
                      {t('impersonatingLabel')}
                    </span>
                    <span className="text-[13px] font-light text-foreground tracking-wide truncate">
                      {impersonatedCompany?.name || tc('loading')}
                    </span>
                  </div>
                  {/* Raw on purpose: a foreground-tinted banner action that
                      grows on hover — no Button variant is this recipe. */}
                  <button
                    onClick={handleExitImpersonation}
                    className="w-full text-center py-2 px-3 rounded-[8px] bg-foreground/5 hover:bg-foreground/10 text-foreground text-[11px] font-medium tracking-[0.08em] transition-all border border-border-dim/50 hover:scale-[1.02]"
                  >
                    {t('exitWorkspace')}
                  </button>
                </div>
              </div>
            )}

          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
