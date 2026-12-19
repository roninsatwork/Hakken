"use client";

import type { Dispatch, SetStateAction } from "react";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Building2, FileText, Gauge, Globe, GraduationCap, SearchCheck, ChartColumn, Bot, Workflow, ShieldCheck, Settings, CreditCard, Wrench, ListChecks, ListTodo, MonitorSpeaker, Phone, Gamepad2, MousePointerClick, ScanSearch, Sparkles, Lightbulb } from 'lucide-react';
import type { Doc } from "@/convex/_generated/dataModel";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import { CORE_MODULES, MENU_FEATURES } from "@/convex/utils/coreModules";

import {
} from "@/convex/utils/coreModules";
import {
  NavItem,

  SubNavItem,
  isSystemSettingsRoute,
} from "./SidebarNavigation";
import { isLearnPath } from "./learnPaths";

/** Insights' Reports: its own address, the front that picks a website, and a website's list and reports. */
const INSIGHTS_REPORTS = /^\/app\/insights(\/?$|(\/[^/]+)?\/reports(\/|$))/;
/** Topical Authority: its front and a website's topics. */
const INSIGHTS_TOPICS = /^\/app\/insights(\/[^/]+)?\/topics(\/|$)/;
/** Topical Maps, at `/app/insights/topical-maps` and each website's own (topical-maps-build-plan-2026-12-10.md). */
const INSIGHTS_MAPS = /^\/app\/insights(\/[^/]+)?\/topical-maps(\/|$)/;
/**
 * Pages, at `/app/insights/pages` and each website's own (insights-pages-plan-2026-12-15.md): every page of a website
 * with each section's figures. A website's own segment is never one of the other items' names.
 */
const INSIGHTS_PAGES = /^\/app\/insights(\/(?!topical-maps|topics|reports)[^/]+)?\/pages(\/|$)/;
/**
 * Cannibalisation, at `/app/insights/cannibalisation` and each website's own (insights-cannibalisation-plan-2026-12-16.md):
 * pairs of pages Google showed for the same keywords, a pair's page and a keyword they share.
 */
const INSIGHTS_CANNIBALISATION = /^\/app\/insights(\/[^/]+)?\/cannibalisation(\/|$)/;
/**
 * Harmonic Centrality, at `/app/insights/centrality` and each website's own (internal-links-build-plan-2026-12-19.md): how
 * easy it is to get to each page of a website from its others.
 */
const INSIGHTS_CENTRALITY = /^\/app\/insights(\/[^/]+)?\/centrality(\/|$)/;
/** Freshness, at `/app/insights/freshness` and each website's own (sitemap-and-freshness-plan-2026-12-18.md): when each page last changed. */
const INSIGHTS_FRESHNESS = /^\/app\/insights(\/[^/]+)?\/freshness(\/|$)/;

export function AdminNavTree({
  activeItem,
  setActiveItem,
  openSections,
  toggleSection,
  isAuditor,
  canSeeAdminSections,
  canManageBilling = false,
  pendingApprovals,
  pendingWorkflowApprovals,
}: {
  activeItem: string;
  setActiveItem: Dispatch<SetStateAction<string>>;
  openSections: Record<string, boolean>;
  toggleSection: (section: string) => void;
  isAuditor: boolean;
  canSeeAdminSections: boolean;
  canManageBilling?: boolean;
  pendingApprovals: { count: number; atLimit: boolean } | undefined;
  pendingWorkflowApprovals: { count: number; atLimit: boolean } | undefined;
}) {
  const t = useTranslations('sidebar');
  const pathname = usePathname();

  return (
    <>
  {!isAuditor && (
    <NavItem
      icon={LayoutDashboard}
      label={t('dashboard')}
      href="/admin"
      isActive={activeItem === 'Admin Dashboard' || (pathname === '/admin')}
      onClick={() => setActiveItem('Admin Dashboard')}
    />
  )}

  {canSeeAdminSections && (
    <NavItem
      icon={Building2}
      label={t('companies')}
      isActive={activeItem === 'Companies' || pathname.startsWith('/admin/companies')}
      onClick={() => setActiveItem('Companies')}
      hasChildren
      isOpen={openSections.companies}
      onToggle={() => toggleSection('companies')}
    >
      <SubNavItem label={t('manageCompanies')} href="/admin/companies" isActive={pathname.startsWith('/admin/companies')} onClick={() => setActiveItem('Companies')} />
    </NavItem>
  )}

  {/*
    Websites, in a section of its own rather than under Companies. A website is
    the core object of this product, not an administrative detail of a tenant,
    and the screens that come next — the fetch queue, cost per target, the
    collecting agent's runs — belong beside it rather than inside company
    management.
  */}
  {canSeeAdminSections && (
    <NavItem
      icon={Globe}
      label={t('websites')}
      isActive={activeItem === 'Websites' || pathname.startsWith('/admin/websites')}
      onClick={() => setActiveItem('Websites')}
      hasChildren
      isOpen={openSections.websites}
      onToggle={() => toggleSection('websites')}
    >
      {/*
        All Websites must not light up while Data Collection is open, so its
        active test excludes the collection routes rather than matching the
        whole prefix. Two lit rows is how a reader stops trusting the sidebar.
      */}
      <SubNavItem label={t('allWebsites')} href="/admin/websites" isActive={pathname.startsWith('/admin/websites') && !pathname.startsWith('/admin/websites/collection') && !pathname.startsWith('/admin/websites/costs')} onClick={() => setActiveItem('Websites')} />
      <SubNavItem label={t('seoCollection')} href="/admin/websites/collection" isActive={pathname.startsWith('/admin/websites/collection')} onClick={() => setActiveItem('Websites')} />
      <SubNavItem label={t('seoCosts')} href="/admin/websites/costs" isActive={pathname.startsWith('/admin/websites/costs')} onClick={() => setActiveItem('Websites')} />
    </NavItem>
  )}

  {/*
    What every signed-in user reads, written here (docs/plans/active/
    knowledge-news-and-digest-plan.md, A3): Knowledge first; News, its sources,
    Google updates and the outbox join it in later phases.
  */}
  {canSeeAdminSections && (
    <NavItem
      icon={FileText}
      label={t('content')}
      isActive={activeItem === 'Content' || pathname.startsWith('/admin/content')}
      onClick={() => setActiveItem('Content')}
      hasChildren
      isOpen={openSections.content}
      onToggle={() => toggleSection('content')}
    >
      <SubNavItem label={t('contentAnalytics')} href="/admin/content/analytics" isActive={pathname.startsWith('/admin/content/analytics')} onClick={() => setActiveItem('Content')} />
      <SubNavItem label={t('knowledge')} href="/admin/content/knowledge" isActive={pathname.startsWith('/admin/content/knowledge')} onClick={() => setActiveItem('Content')} />
      <SubNavItem label={t('news')} href="/admin/content/news" isActive={pathname === '/admin/content/news' || pathname.startsWith('/admin/content/news/')} onClick={() => setActiveItem('Content')} />
      <SubNavItem label={t('googleUpdates')} href="/admin/content/google-updates" isActive={pathname.startsWith('/admin/content/google-updates')} onClick={() => setActiveItem('Content')} />
      <SubNavItem label={t('whoToFollow')} href="/admin/content/who-to-follow" isActive={pathname.startsWith('/admin/content/who-to-follow')} onClick={() => setActiveItem('Content')} />
      {/* The topic list Knowledge, Helpful content and Who to follow share (insights-helpful-content-plan.md, IH20). */}
      <SubNavItem label={t('topics')} href="/admin/content/topics" isActive={pathname.startsWith('/admin/content/topics')} onClick={() => setActiveItem('Content')} />
      <SubNavItem label={t('outbox')} href="/admin/content/outbox" isActive={pathname.startsWith('/admin/content/outbox')} onClick={() => setActiveItem('Content')} />
    </NavItem>
  )}

  {/*
    One item for every AI screen (wiki-sonae-catch-up-plan-2026-11-21.md,
    S0). Tools and Tool servers moved with the rest into the menu down the
    left of the AI pages, which admin/ai/_components/aiMenu.ts lists.
  */}
  <NavItem
    icon={Bot}
    label={t('ai')}
    href="/admin/ai"
    isActive={pathname === '/admin/ai' || pathname.startsWith('/admin/ai/')}
    onClick={() => setActiveItem('Artificial Intelligence')}
  />

  {canSeeAdminSections && (
    <NavItem
      icon={Workflow}
      label={t('agents')}
      isActive={
        activeItem === 'Agents' || 
        activeItem === 'Agent Approvals' ||
        activeItem === 'Manage Agents' || 
        activeItem === 'Workflows' || 
        activeItem === 'Manage Workflows' ||
        activeItem === 'Workflow Runs' || 
        activeItem === 'Schedules'
      }
      onClick={() => setActiveItem('Agents')}
      hasChildren
      isOpen={openSections.agents}
      onToggle={() => toggleSection('agents')}
    >
      <SubNavItem label={t('manageAgents')} href="/admin/agents" isActive={pathname.startsWith('/admin/agents')} onClick={() => setActiveItem('Manage Agents')} />

      <SubNavItem label={t('manageWorkflows')} href="/admin/workflows" isActive={pathname === '/admin/workflows'} onClick={() => setActiveItem('Manage Workflows')} />
      <SubNavItem label={t('workflowRuns')} href="/admin/workflows/executions" isActive={pathname.startsWith('/admin/workflows/executions')} onClick={() => setActiveItem('Workflow Runs')} badge={pendingWorkflowApprovals?.count} badgeAtLimit={pendingWorkflowApprovals?.atLimit} />
      <SubNavItem label={t('schedules')} href="/admin/workflows/schedules" isActive={pathname.startsWith('/admin/workflows/schedules')} onClick={() => setActiveItem('Schedules')} />
    </NavItem>
  )}

  {/*
    After Agents and before Settings, at the top level.

    Top level rather than a child of Artificial Intelligence:
    the person who opens this is a compliance officer or an
    executive rather than an AI administrator, and buried one
    level down under a heading about AI they would never find
    it. Sat above Companies for a while and read as the first
    thing the product was about, which it is not — it belongs
    beside the things it governs, after the assistants and
    workflows and before the platform's own settings.

    Approvals moved here from under Agents and the audit trail
    was promoted out of Settings — both live here now and
    nowhere else, because two places showing the same queue is
    worse than one place in the wrong section.
  */}
  <NavItem
    icon={ShieldCheck}
    label={t('governance')}
    isActive={pathname.startsWith('/admin/governance')}
    onClick={() => setActiveItem('Governance')}
    hasChildren
    isOpen={openSections.governance}
    onToggle={() => toggleSection('governance')}
  >
    <SubNavItem label={t('governanceOverview')} href="/admin/governance" isActive={pathname === '/admin/governance'} onClick={() => setActiveItem('Governance')} />
    <SubNavItem label={t('aiRegister')} href="/admin/governance/register" isActive={pathname.startsWith('/admin/governance/register')} onClick={() => setActiveItem('Governance')} />
    <SubNavItem label={t('governanceApprovals')} href="/admin/governance/approvals" isActive={pathname.startsWith('/admin/governance/approvals')} onClick={() => setActiveItem('Governance')} badge={pendingApprovals?.count} badgeAtLimit={pendingApprovals?.atLimit} />
    <SubNavItem label={t('auditTrail')} href="/admin/governance/audit-trail" isActive={pathname.startsWith('/admin/governance/audit-trail')} onClick={() => setActiveItem('Governance')} />
    <SubNavItem label={t('policiesInForce')} href="/admin/governance/policies" isActive={pathname.startsWith('/admin/governance/policies')} onClick={() => setActiveItem('Governance')} />
  </NavItem>

  {canSeeAdminSections && (
    <>
      <NavItem
        icon={Settings}
        label={t('settings')}
        isActive={(pathname.startsWith('/admin/settings') &&
          !pathname.startsWith('/admin/settings/scripts')) ||
          activeItem === 'System Settings' ||
          activeItem === 'API Keys' ||
          activeItem === 'Webhook Deliveries' ||
          activeItem === 'Analytics' || activeItem === 'PlatformBilling'}
        onClick={() => setActiveItem('System Settings')}
        hasChildren
        isOpen={openSections.settings}
        onToggle={() => toggleSection('settings')}
      >
        <SubNavItem label={t('systemSettings')} href="/admin/settings" isActive={isSystemSettingsRoute(pathname)} onClick={() => setActiveItem('System Settings')} />
        <SubNavItem label={t('plans')} href="/admin/settings/plans" isActive={activeItem === 'Plans' || pathname.startsWith('/admin/settings/plans')} onClick={() => setActiveItem('Plans')} />
        {/* What each kind of work really costs against its credits (docs/plans/active/usage-credits-plan.md, step 2). */}
        <SubNavItem label={t('creditPrices')} href="/admin/settings/credit-prices" isActive={pathname.startsWith('/admin/settings/credit-prices')} onClick={() => setActiveItem('Credit prices')} />
        {/* The packs a company has each month, and what goes on each month's invoice (plans-and-credit-packs-plan-2026-12-02.md). */}
        <SubNavItem label={t('creditPacks')} href="/admin/settings/credit-packs" isActive={pathname.startsWith('/admin/settings/credit-packs')} onClick={() => setActiveItem('Credit packs')} />
        <SubNavItem label={t('invoices')} href="/admin/settings/invoices" isActive={pathname.startsWith('/admin/settings/invoices')} onClick={() => setActiveItem('Invoices')} />
        {canManageBilling && <SubNavItem label={t('billing')} href="/admin/settings/billing" isActive={pathname.startsWith('/admin/settings/billing')} onClick={() => setActiveItem('PlatformBilling')} />}
        <SubNavItem label={t('apiKeys')} href="/admin/settings/api-keys" isActive={activeItem === 'API Keys' || pathname.startsWith('/admin/settings/api-keys')} onClick={() => setActiveItem('API Keys')} />
        <SubNavItem label={t('analytics')} href="/admin/settings/analytics" isActive={activeItem === 'Analytics' || pathname === '/admin/settings/analytics'} onClick={() => setActiveItem('Analytics')} />
      </NavItem>

      <NavItem
        icon={Wrench}
        label={t('maintenance')}
        isActive={activeItem === 'Maintenance' ||
          activeItem === 'Health' ||
          activeItem === 'Scripts' ||
          activeItem === 'Auth Diagnostics' ||
          pathname.startsWith('/admin/health') ||
          pathname.startsWith('/admin/connections') ||
          pathname.startsWith('/admin/settings/scripts') ||
          pathname.startsWith('/admin/auth-diagnostics')}
        onClick={() => setActiveItem('Maintenance')}
        hasChildren
        isOpen={openSections.maintenance}
        onToggle={() => toggleSection('maintenance')}
      >
        {/* One screen. Run Observatory asked "how are my agents
            doing" and System Health asked "is anything broken" —
            the same question at two altitudes, answered twice in
            different words, both leading with counters that read
            zero on a healthy platform. */}
        <SubNavItem label={t('health')} href="/admin/health" isActive={pathname === '/admin/health'} onClick={() => setActiveItem('Health')} />
        {/* Every wiki's last nightly check-up, and a row opens that
            wiki's Check-up (wiki-sonae-catch-up-plan-2026-11-21.md, S8). */}
        <SubNavItem label={t('wikiCheckups')} href="/admin/health/wikis" isActive={pathname.startsWith('/admin/health/wikis')} onClick={() => setActiveItem('Health')} />
        {/* Health reads the platform's own tables; this one
            asks the outside world whether it is still there
            (seven-gaps plan, phase 2). */}
        <SubNavItem label={t('connections')} href="/admin/connections" isActive={pathname.startsWith('/admin/connections')} onClick={() => setActiveItem('Connections')} />
        <SubNavItem label={t('scripts')} href="/admin/settings/scripts" isActive={activeItem === 'Scripts' || pathname.startsWith('/admin/settings/scripts')} onClick={() => setActiveItem('Scripts')} />
        <SubNavItem label={t('authDiagnostics')} href="/admin/auth-diagnostics" isActive={activeItem === 'Auth Diagnostics' || pathname.startsWith('/admin/auth-diagnostics')} onClick={() => setActiveItem('Auth Diagnostics')} />
      </NavItem>

      <NavItem
        icon={ShieldCheck}
        label={t('userManagement')}
        isActive={activeItem === 'System Admins' || pathname.startsWith('/admin/super-admins')}
        onClick={() => setActiveItem('System Admins')}
        hasChildren
        isOpen={openSections.superAdmins}
        onToggle={() => toggleSection('superAdmins')}
      >
        <SubNavItem label={t('allUsers')} href="/admin/directory" isActive={pathname.startsWith('/admin/directory')} onClick={() => setActiveItem('All Users')} />
        <SubNavItem label={t('systemAdmins')} href="/admin/super-admins" isActive={pathname === '/admin/super-admins'} onClick={() => setActiveItem('System Admins')} />
        <SubNavItem label={t('invitations')} href="/admin/super-admins/invite" isActive={pathname.startsWith('/admin/super-admins/invite')} onClick={() => setActiveItem('System Admins')} />
      </NavItem>
    </>
  )}
    </>
  );
}

export function UserNavTree({
  activeItem,
  setActiveItem,
  openSections,
  toggleSection,
  isSuperAdmin,
  hasCapability,
  user,
}: {
  activeItem: string;
  setActiveItem: Dispatch<SetStateAction<string>>;
  openSections: Record<string, boolean>;
  toggleSection: (section: string) => void;
  isSuperAdmin: boolean;
  hasCapability: (key: string) => boolean;
  user: Doc<"users"> | null | undefined;
}) {
  const t = useTranslations('sidebar');
  const pathname = usePathname();
  const settings = useSystemSettings();
  /** The company's own admin: Settings' other pages are theirs alone. */
  const companyAdmin = !isSuperAdmin && user?.role === "ADMIN";

  return (
    <>
  <NavItem
    icon={LayoutDashboard}
    label={t('dashboard')}
    href="/app"
    isActive={activeItem === 'Dashboard' || (pathname === '/app')}
    onClick={() => setActiveItem('Dashboard')}
  />

  <NavItem
    icon={Bot}
    label={t('askPlatform', { platformName: settings.platformName })}
    href="/app/assistant"
    isActive={activeItem === 'Assistant' || pathname.startsWith('/app/assistant')}
    onClick={() => setActiveItem('Assistant')}
  />

  {/* Insights, under Ask Hakken where it was until 4 December 2026, opening to its pages: Topical Authority first,
      with more to come (the Topics canvas; Anthony, 6 December 2026: "insights needs a sub menu called Topical
      Authority as we are going to be adding more pages"). Shown while the company has it. */}
  {hasCapability(MENU_FEATURES.insights) && (
  <NavItem
    icon={Lightbulb}
    label={t('insights')}
    isActive={activeItem === 'Insights' || pathname.startsWith('/app/insights')}
    onClick={() => setActiveItem('Insights')}
    hasChildren
    isOpen={openSections.insights}
    onToggle={() => toggleSection('insights')}
  >
    {/* His order and names (Anthony, 19 December 2026: "Can we change SEO Reports to Reports", then the list). Insights' own
        address opens Reports. */}
    <SubNavItem label={t('reports')} href="/app/insights/reports" isActive={INSIGHTS_REPORTS.test(pathname)} onClick={() => setActiveItem('Insights')} />
    <SubNavItem label={t('insightsPages')} href="/app/insights/pages" isActive={INSIGHTS_PAGES.test(pathname)} onClick={() => setActiveItem('Insights')} />
    <SubNavItem label={t('insightsFreshness')} href="/app/insights/freshness" isActive={INSIGHTS_FRESHNESS.test(pathname)} onClick={() => setActiveItem('Insights')} />
    <SubNavItem label={t('insightsCentrality')} href="/app/insights/centrality" isActive={INSIGHTS_CENTRALITY.test(pathname)} onClick={() => setActiveItem('Insights')} />
    <SubNavItem label={t('topicalMaps')} href="/app/insights/topical-maps" isActive={INSIGHTS_MAPS.test(pathname)} onClick={() => setActiveItem('Insights')} />
    <SubNavItem label={t('topicalAuthority')} href="/app/insights/topics" isActive={INSIGHTS_TOPICS.test(pathname)} onClick={() => setActiveItem('Insights')} />
    <SubNavItem label={t('insightsCannibalisation')} href="/app/insights/cannibalisation" isActive={INSIGHTS_CANNIBALISATION.test(pathname)} onClick={() => setActiveItem('Insights')} />
  </NavItem>
  )}

  {hasCapability(CORE_MODULES.tasks) && (
  <NavItem
    icon={ListChecks}
    label={t('tasks')}
    href="/app/tasks"
    isActive={activeItem === 'Tasks' || pathname.startsWith('/app/tasks')}
    onClick={() => setActiveItem('Tasks')}
  />
  )}

  {hasCapability(CORE_MODULES.calls) && (
  <NavItem
    icon={Phone}
    label={t('calls')}
    href="/app/calls"
    isActive={activeItem === 'Calls' || pathname.startsWith('/app/calls')}
    onClick={() => setActiveItem('Calls')}
  />
  )}

  {/*
    Visibility (called Discovery until 2026-10-11, menu-names-plan.md):
    Websites, the company's websites with their competitors — a
    website is switched from its own header (docs/plans/active/
    sites-website-switcher-plan.md, W5 — Anthony, 2026-10-01) — then Keyword
    research (docs/plans/active/keyword-research-plan.md, 2026-10-04). Each
    sub-item is lit on its own pages only.
  */}
  {hasCapability(MENU_FEATURES.visibility) && (
  <NavItem
    icon={Globe}
    label={t('sites')}
    isActive={activeItem === 'Sites' || pathname.startsWith('/app/sites') || pathname.startsWith('/app/keyword-research')}
    onClick={() => setActiveItem('Sites')}
    hasChildren
    isOpen={openSections.sites}
    onToggle={() => toggleSection('sites')}
  >
    <SubNavItem label={t('yourSites')} href="/app/sites" isActive={pathname.startsWith('/app/sites')} onClick={() => setActiveItem('Sites')} />
    <SubNavItem label={t('keywordResearch')} href="/app/keyword-research" isActive={pathname.startsWith('/app/keyword-research')} onClick={() => setActiveItem('Sites')} />
  </NavItem>
  )}

  {/* What AI assistants say about each own website and its rivals, straight after Visibility, whose collection fills it
      (docs/plans/active/generative-search-mentions-plan-2026-11-24.md, G1; Anthony, 2026-11-24). */}
  {hasCapability(MENU_FEATURES.generativeSearch) && (
  <NavItem
    icon={Sparkles}
    label={t('generativeSearch')}
    href="/app/generative-search"
    isActive={activeItem === 'GenerativeSearch' || pathname.startsWith('/app/generative-search')}
    onClick={() => setActiveItem('GenerativeSearch')}
  />
  )}

  {/* Each own website's real clicks from Google (docs/plans/active/search-console-plan.md, SC1). */}
  {hasCapability(MENU_FEATURES.searchConsole) && (
  <NavItem
    icon={SearchCheck}
    label={t('searchConsole')}
    href="/app/search-console"
    isActive={activeItem === 'Search Console' || pathname.startsWith('/app/search-console')}
    onClick={() => setActiveItem('Search Console')}
  />
  )}

  {/* Each own website's real clicks from Bing, beside Google's (docs/plans/active/bing-webmaster-plan.md, BW4): straight after Search Console. */}
  {hasCapability(MENU_FEATURES.bingWebmaster) && (
  <NavItem
    icon={ScanSearch}
    label={t('bingWebmaster')}
    href="/app/bing-webmaster"
    isActive={activeItem === 'BingWebmaster' || pathname.startsWith('/app/bing-webmaster')}
    onClick={() => setActiveItem('BingWebmaster')}
  />
  )}

  {/*
    Each own website's Google Analytics (docs/plans/active/google-analytics-plan.md,
    GA1): its own item after Search Console, "Google Analytics" (§10, Q7), with
    its own key — Admin's System Settings → Analytics keeps 'Analytics'.
  */}
  {hasCapability(MENU_FEATURES.googleAnalytics) && (
  <NavItem
    icon={ChartColumn}
    label={t('googleAnalytics')}
    href="/app/analytics"
    isActive={activeItem === 'GoogleAnalytics' || pathname.startsWith('/app/analytics')}
    onClick={() => setActiveItem('GoogleAnalytics')}
  />
  )}

  {/* Each own website's Microsoft Clarity, after Google Analytics like the other sources (insights-analyst-plan.md I27). */}
  {hasCapability(MENU_FEATURES.clarity) && (
  <NavItem
    icon={MousePointerClick}
    label={t('clarity')}
    href="/app/clarity"
    isActive={activeItem === 'Clarity' || pathname.startsWith('/app/clarity')}
    onClick={() => setActiveItem('Clarity')}
  />
  )}

  {/*
    Reading room (Learn, then Insights, until 2026-10-11, menu-names-plan.md),
    after Google Analytics, for every signed-in user: News, Who to follow,
    Knowledge and Helpful content behind one item, with their own side menu
    (knowledge-news-and-digest-plan.md, revised again 2026-10-01, R4).
  */}
  <NavItem
    icon={GraduationCap}
    label={t('learn')}
    href="/app/news"
    isActive={activeItem === 'Learn' || isLearnPath(pathname)}
    onClick={() => setActiveItem('Learn')}
  />

  {/*
    What Hakken keeps doing for the person reading — theirs alone (docs/plans/active/hakken-tasks-plan.md, 1.5),
    after Reading room since 2026-10-11 (menu-names-plan.md).
  */}
  {hasCapability(MENU_FEATURES.hakkenTasks) && (
  <NavItem
    icon={ListTodo}
    label={t('hakkenTasks', { platformName: settings.platformName })}
    href="/app/hakken-tasks"
    isActive={activeItem === 'PlatformTasks' || pathname.startsWith('/app/hakken-tasks')}
    onClick={() => setActiveItem('PlatformTasks')}
  />
  )}

  {/*
    Usage, after Hakken tasks: where the company's credits go (docs/plans/active/usage-credits-plan.md, step 3). One
    item, as Google Analytics has, since 2026-11-23: its pages are in its own menu beside them
    (usage-for-clients-plan-2026-11-23.md).
  */}
  <NavItem
    icon={Gauge}
    label={t('usage')}
    href="/app/usage"
    isActive={activeItem === 'Usage' || pathname.startsWith('/app/usage')}
    onClick={() => setActiveItem('Usage')}
  />

  {hasCapability(CORE_MODULES.reception) && (
  <NavItem
    icon={MonitorSpeaker}
    label={t('reception')}
    href="/app/reception"
    isActive={activeItem === 'Reception' || pathname.startsWith('/app/reception')}
    onClick={() => setActiveItem('Reception')}
  />
  )}





  {/*
    The customer's own governance section, scoped to their
    workspace. Offered to the people who run a workspace and
    to anyone brought in to audit it — the compliance officer
    this whole layer exists for is one of the latter, and
    never a platform administrator.
  */}
  {(user?.role === "ADMIN" || user?.role === "AUDITOR") && (
    <NavItem
      icon={ShieldCheck}
      label={t('governance')}
      isActive={pathname.startsWith('/app/governance')}
      onClick={() => setActiveItem('Workspace Governance')}
      hasChildren
      isOpen={openSections.workspaceGovernance}
      onToggle={() => toggleSection('workspaceGovernance')}
    >
      <SubNavItem label={t('governanceOverview')} href="/app/governance" isActive={pathname === '/app/governance'} onClick={() => setActiveItem('Workspace Governance')} />
      <SubNavItem label={t('aiRegister')} href="/app/governance/register" isActive={pathname.startsWith('/app/governance/register')} onClick={() => setActiveItem('Workspace Governance')} />
      <SubNavItem label={t('auditTrail')} href="/app/governance/audit-trail" isActive={pathname.startsWith('/app/governance/audit-trail')} onClick={() => setActiveItem('Workspace Governance')} />
      <SubNavItem label={t('policiesInForce')} href="/app/governance/policies" isActive={pathname.startsWith('/app/governance/policies')} onClick={() => setActiveItem('Workspace Governance')} />
    </NavItem>
  )}

  {/* Settings: Your websites for everyone in a company, and for a super admin in a company's workspace (Anthony,
      5 December 2026: "i want all users to be able to see this"); its other pages stay the company admin's. With
      Your websites its one page, Settings opens it straight away: no drop-down for one item (Anthony, the same day:
      "why do we have a drop down for only one menu item"). */}
  {user && (!isSuperAdmin || Boolean(user.impersonatingCompanyId)) && !companyAdmin && (
    <NavItem icon={Building2} label={t('organization')} href="/app/settings/websites"
      isActive={activeItem === 'OrganizationWebsites' || pathname.startsWith('/app/settings/websites')} onClick={() => setActiveItem('OrganizationWebsites')} />
  )}
  {companyAdmin && (
    <NavItem
      icon={Building2}
      label={t('organization')}
      isActive={activeItem === 'Organization Dashboard' || activeItem === 'OrganizationWebsites' || activeItem === 'Organization Team' || activeItem === 'Auth Diagnostics'}
      onClick={() => setActiveItem(companyAdmin ? 'Organization Dashboard' : 'OrganizationWebsites')}
      hasChildren
      isOpen={openSections.organization}
      onToggle={() => toggleSection('organization')}
    >
      {companyAdmin && <SubNavItem label={t('dashboard')} href="/app/settings" isActive={activeItem === 'Organization Dashboard'} onClick={() => setActiveItem('Organization Dashboard')} />}
      {/* Settings → Your websites (clients-mix-build-plan-2026-12-05.md): each website's own settings. */}
      <SubNavItem label={t('yourWebsites')} href="/app/settings/websites" isActive={activeItem === 'OrganizationWebsites'} onClick={() => setActiveItem('OrganizationWebsites')} />
      {companyAdmin && <SubNavItem label={t('teamMembers')} href="/app/settings/team" isActive={activeItem === 'Organization Team'} onClick={() => setActiveItem('Organization Team')} />}
      {companyAdmin && <SubNavItem label={t('authDiagnostics')} href="/app/settings/auth-diagnostics" isActive={activeItem === 'Auth Diagnostics' || pathname.startsWith('/app/settings/auth-diagnostics')} onClick={() => setActiveItem('Auth Diagnostics')} />}
    </NavItem>
  )}

  {!isSuperAdmin && user?.role === "ADMIN" && !user.impersonatingCompanyId && (
    <NavItem icon={CreditCard} label={t('billing')} href="/app/settings/billing"
      isActive={pathname.startsWith('/app/settings/billing')} onClick={() => setActiveItem('Billing')} />
  )}

  {/* template:remove:start arcade */}
  {settings.diagnosticRoutingEnabled && (
    <NavItem
      icon={Gamepad2}
      label={t('arcade')}
      isActive={activeItem === 'Arcade' || activeItem === 'RoninsRun' || activeItem === 'RoninsRun3D'}
      onClick={() => setActiveItem('Arcade')}
      hasChildren
      isOpen={openSections.arcade}
      onToggle={() => toggleSection('arcade')}
    >
      <SubNavItem label={t('roninsRun')} href="/app/arcade/ronins-run" isActive={activeItem === 'RoninsRun'} onClick={() => setActiveItem('RoninsRun')} />
      <SubNavItem label={t('roninsRun3D')} href="/app/arcade/ronins-run-3d" isActive={activeItem === 'RoninsRun3D'} onClick={() => setActiveItem('RoninsRun3D')} />
    </NavItem>
  )}
  {/* template:remove:end */}

    </>
  );
}
