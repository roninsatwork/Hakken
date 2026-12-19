"use client";

import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useParams, useRouter } from "next/navigation";
import { Button } from "@/src/ui/components/screens/Button";
import {
  Activity,
  AppWindow,
  Blocks,
  Coins,
  BookOpen,
  BrainCircuit,
  Building2,
  CircleDollarSign,
  ClipboardCheck,
  Code2,
  Cpu,
  FilePlus2,
  FileText,
  Gauge,
  Globe,
  Inbox,
  LayoutDashboard,
  ListPlus,
  ListTodo,
  Loader2,
  MessageCircle,
  MessageCircleQuestion,
  MessageSquareText,
  Monitor,
  Network,
  NotebookPen,
  Palette,
  PhoneCall,
  Puzzle,
  Scale,
  ShieldCheck,
  Stethoscope,
  TerminalSquare,
  UserCheck,
  UserPlus,
  Users,
  Trash2,
} from "lucide-react";
import { DetailLayout } from "@/src/ui/components/screens/DetailLayout";
import { RowIconButton } from "@/src/ui/components/screens/Table";
import { DeleteCompanyDialog } from "../DeleteCompanyDialog";
import { useTranslations } from "next-intl";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";

/** The wiki's own pages under a company's wiki, each its own menu line; any other word there is one wiki page, or New goal. */
const WIKI_OWN_PAGES = ["map", "add", "waiting", "ask", "checkup"] as const;

function matchesCompanyRoute(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function getWidgetSectionHref(companyHref: string, section: string) {
  return `${companyHref}/widget?section=${section}`;
}

export default function CompanyDashboardLayout({ children }: { children: React.ReactNode }) {
  const t = useTranslations("admin.companyDetails.layout");
  const params = useParams();
  const companyId = params.id as Id<"companies">;
  const company = useQuery(api.companies.getCompanyById, { id: companyId });
  const router = useRouter();
  const currentUser = useQuery(api.users.getMe);
  const impersonateCompany = useMutation(api.users.impersonateCompany);
  const action = useAdminAction({ scope: "admin-company-impersonate" });
  const tList = useTranslations("admin.companies");
  const deleteCompany = useMutation(api.companies.deleteCompany);
  const remover = useAdminAction({ scope: "admin-company-delete" });
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const { platformName } = useSystemSettings();

  // Delete is on the company's own page, not its row in the list: a row opens its page or carries buttons, never both
  // (docs/design-system/components/RowActions).
  const confirmDelete = async () => {
    setDeleteError("");
    const outcome = await remover.run(() => deleteCompany({ id: companyId }), {
      suppressErrorToast: true,
      fallbackMessage: tList("errors.deleteFailed"),
    });
    if (outcome.ok) router.push("/admin/companies");
    else setDeleteError(outcome.message);
  };

  const handleImpersonate = async () => {
    await action.run(
      async () => {
        await impersonateCompany({ companyId });
        router.push("/app");
      },
      { fallbackMessage: t("impersonateFailed") },
    );
  };

  if (company === undefined) {
    return <div className="p-8 text-secondary">{t("loadingWorkspace")}</div>;
  }
  if (!company) {
    return <div className="p-8 text-destructive">{t("notFound")}</div>;
  }

  const companyHref = `/admin/companies/${companyId}`;
  const aiHref = `${companyHref}/ai`;
  const websitesHref = `${companyHref}/websites`;
  const tabs = [
    { label: t("tabs.dashboard"), href: companyHref, icon: LayoutDashboard },
    { label: t("tabs.overview"), href: `${companyHref}/overview`, icon: FileText },
    {
      // The company's estate: the websites it owns and the competitors each
      // is compared with. A link, not a menu: the section carries its own
      // menu down the left, with a website chooser that narrows every page
      // (docs/plans/active/websites-section-menu-plan.md).
      label: t("tabs.websites"),
      href: websitesHref,
      icon: Globe,
      matches: (pathname: string) => matchesCompanyRoute(pathname, websitesHref),
    },
    {
      label: t("tabs.directory"),
      href: `${companyHref}/directory`,
      icon: Users,
      matches: (pathname: string) => (
        matchesCompanyRoute(pathname, `${companyHref}/directory`)
        || matchesCompanyRoute(pathname, `${companyHref}/users`)
        || matchesCompanyRoute(pathname, `${companyHref}/invites`)
      ),
      dropdownItems: [
        {
          label: t("tabs.directory"),
          href: `${companyHref}/directory/users`,
          icon: Users,
          matches: (pathname: string) => (
            pathname === `${companyHref}/directory`
            || matchesCompanyRoute(pathname, `${companyHref}/directory/users`)
            || matchesCompanyRoute(pathname, `${companyHref}/users`)
          ),
        },
        {
          label: t("tabs.invites"),
          href: `${companyHref}/directory/invites`,
          icon: UserPlus,
          matches: (pathname: string) => (
            matchesCompanyRoute(pathname, `${companyHref}/directory/invites`)
            || matchesCompanyRoute(pathname, `${companyHref}/invites`)
          ),
        },
      ],
    },
    {
      label: t("tabs.ai"),
      href: aiHref,
      icon: BrainCircuit,
      matches: (pathname: string) => (
        matchesCompanyRoute(pathname, aiHref)
        || matchesCompanyRoute(pathname, `${companyHref}/knowledge`)
        || matchesCompanyRoute(pathname, `${companyHref}/system-prompt`)
        || matchesCompanyRoute(pathname, `${companyHref}/rules`)
        || matchesCompanyRoute(pathname, `${companyHref}/models`)
        || matchesCompanyRoute(pathname, `${companyHref}/chat-logs`)
      ),
      dropdownItems: [
        {
          label: t("tabs.overview"),
          href: aiHref,
          icon: Gauge,
          matches: (pathname: string) => pathname === aiHref,
        },
        {
          // What used to be the company's Dashboard tab: tokens, quota, provider
          // spend. It was an AI usage report filed under a name nobody looking
          // for AI usage would open.
          label: t("tabs.aiUsage"),
          href: `${aiHref}/usage`,
          icon: Activity,
        },
        {
          // What the AI handled, in a person's hours (money view).
          label: t("tabs.value"),
          href: `${aiHref}/money`,
          icon: CircleDollarSign,
        },
        {
          // The wiki replaced Knowledge as the way this company knows things
          // (wiki-replaces-knowledge plan, stage three): importing happens on
          // the Wiki screen and answers come from its pages. The old
          // Knowledge route stays reachable as the archive of source
          // documents behind each page's receipts, but it is no longer a
          // destination the menu offers.
          label: t("tabs.wiki"),
          href: `${aiHref}/pages`,
          icon: BookOpen,
          matches: (pathname: string) => (
            (matchesCompanyRoute(pathname, `${aiHref}/pages`)
              && !WIKI_OWN_PAGES.some((page) => matchesCompanyRoute(pathname, `${aiHref}/pages/${page}`)))
            || matchesCompanyRoute(pathname, `${aiHref}/knowledge`)
            || matchesCompanyRoute(pathname, `${companyHref}/knowledge`)
          ),
        },
        {
          // The wiki's map, a line of its own beside the Wiki (wiki-sonae-
          // catch-up-plan-2026-11-21.md, S2), as in the AI section's menu.
          label: t("tabs.wikiMap"),
          href: `${aiHref}/pages/map`,
          icon: Network,
        },
        // The wiki's long page became five (S6), each a line here as in the
        // AI section's menu. New goal opens from the Wiki, so it keeps Wiki lit.
        { label: t("tabs.wikiAdd"), href: `${aiHref}/pages/add`, icon: FilePlus2 },
        { label: t("tabs.wikiWaiting"), href: `${aiHref}/pages/waiting`, icon: Inbox },
        { label: t("tabs.wikiAsk"), href: `${aiHref}/pages/ask`, icon: MessageCircle },
        { label: t("tabs.wikiCheckup"), href: `${aiHref}/pages/checkup`, icon: Stethoscope },
        {
          // Every brain's gaps get a dedicated screen (Anthony's ruling,
          // 2026-08-17) — this company's own, beside its Wiki.
          label: t("tabs.unanswered"),
          href: `${aiHref}/unanswered`,
          icon: MessageCircleQuestion,
        },
        {
          // The brain's diary (watch-it-think plan, phase 4): what this
          // company's wiki learned, as a feed, beside the Wiki it feeds.
          label: t("tabs.diary"),
          href: `${aiHref}/diary`,
          icon: NotebookPen,
        },
        // Saved Answers and Memory folded into the Wiki (one-brain-plan.md,
        // phase 3): answers file through the save button with the chat as
        // their receipt, facts live as pinned corrections, and instructions
        // as AI Rules. Their addresses redirect.
        {
          label: t("tabs.skills"),
          href: `${aiHref}/skills`,
          icon: Puzzle,
        },
        {
          label: t("tabs.prompt"),
          href: `${aiHref}/prompt`,
          icon: TerminalSquare,
          matches: (pathname: string) => (
            matchesCompanyRoute(pathname, `${aiHref}/prompt`)
            || matchesCompanyRoute(pathname, `${companyHref}/system-prompt`)
          ),
        },
        {
          label: t("tabs.aiRules"),
          href: `${aiHref}/rules`,
          icon: ShieldCheck,
          matches: (pathname: string) => (
            matchesCompanyRoute(pathname, `${aiHref}/rules`)
            || matchesCompanyRoute(pathname, `${companyHref}/rules`)
          ),
        },
        {
          label: t("tabs.aiModels"),
          href: `${aiHref}/models`,
          icon: Cpu,
          matches: (pathname: string) => (
            matchesCompanyRoute(pathname, `${aiHref}/models`)
            || matchesCompanyRoute(pathname, `${companyHref}/models`)
          ),
        },
        {
          label: t("tabs.decisions"),
          href: `${aiHref}/decisions`,
          icon: Scale,
          matches: (pathname: string) => matchesCompanyRoute(pathname, `${aiHref}/decisions`),
        },
        {
          label: t("tabs.evals"),
          href: `${aiHref}/evals`,
          icon: ClipboardCheck,
        },
        {
          label: t("tabs.chatLogs"),
          href: `${aiHref}/chat-logs`,
          icon: MessageSquareText,
          matches: (pathname: string) => (
            matchesCompanyRoute(pathname, `${aiHref}/chat-logs`)
            || matchesCompanyRoute(pathname, `${companyHref}/chat-logs`)
          ),
        },
        {
          // Seeing the work (seven-gaps plan, phase 1): the calls the AI
          // took, beside the chats it had.
          label: t("tabs.calls"),
          href: `${companyHref}/calls`,
          icon: PhoneCall,
        },
        // No Mailbox: Hakken does not use Gmail (Anthony, 2026-10-09), so there is no mail to show.
      ],
    },
    // Everyone's Hakken tasks in the company, with who asked (docs/plans/active/hakken-tasks-plan.md, 1.5).
    { label: t("tabs.hakkenTasks", { platformName }), href: `${companyHref}/hakken-tasks`, icon: ListTodo },
    {
      label: t("tabs.widget"),
      href: `${companyHref}/widget`,
      icon: AppWindow,
      dropdownItems: [
        {
          label: t("tabs.appearance"),
          href: `${companyHref}/widget`,
          icon: Palette,
          matches: (pathname: string, searchParams: URLSearchParams) => (
            pathname === `${companyHref}/widget`
            && (!searchParams.get("section") || searchParams.get("section") === "appearance")
          ),
        },
        {
          label: t("tabs.welcomeScreen"),
          href: getWidgetSectionHref(companyHref, "welcome-screen"),
          icon: Monitor,
          query: { section: "welcome-screen" },
        },
        {
          label: t("tabs.conversationStarters"),
          href: getWidgetSectionHref(companyHref, "conversation-starters"),
          icon: ListPlus,
          query: { section: "conversation-starters" },
        },
        {
          label: t("tabs.greeting"),
          href: getWidgetSectionHref(companyHref, "greeting"),
          icon: MessageSquareText,
          query: { section: "greeting" },
        },
        {
          label: t("tabs.integration"),
          href: getWidgetSectionHref(companyHref, "integration"),
          icon: Code2,
          query: { section: "integration" },
        },
      ],
    },
    // What this workspace can reach. Super admin only, so the tab is not
    // offered to anyone who would only find a refusal behind it.
    ...(currentUser?.role === "SUPER_ADMIN"
      ? [{
          label: t("tabs.features"),
          href: `${companyHref}/features`,
          icon: Blocks,
        }, {
          // Its plan, its monthly credit pack and the extra packs it was given (plans-and-credit-packs-plan-2026-12-02.md).
          label: t("tabs.planAndCredits"),
          href: `${companyHref}/plan`,
          icon: Coins,
          matches: (pathname: string) => matchesCompanyRoute(pathname, `${companyHref}/plan`),
        }]
      : []),
  ];

  return (
    <DetailLayout
      leading={
        <Building2 className="w-6 h-6 text-brand shrink-0" />
      }
      title={t("workspaceTitle", { name: company.name })}
      description={company.description || t("defaultDescription")}
      tabs={tabs}
      rootHref={companyHref}
      back={{ label: t("backToCompanies"), href: "/admin/companies" }}
      actions={
        <>
            {currentUser?.role === "SUPER_ADMIN" && (
                // Outlined: the company's own page has the cream button (one cream button a page).
                <Button
                  variant="outline"
                  onClick={handleImpersonate}
                  disabled={action.isBusy()}
                >
                  {action.isBusy() ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserCheck className="w-3.5 h-3.5" />}
                  {t("impersonate")}
                </Button>
            )}
            <RowIconButton label={tList("deleteAndWipe")} tone="danger" onClick={() => setDeleting(true)}>
              <Trash2 className="w-4 h-4" />
            </RowIconButton>
        </>
      }
    >
      {children}
      <DeleteCompanyDialog
        companyName={deleting ? company.name : null}
        isSubmitting={remover.isBusy()}
        error={deleteError}
        onClose={() => {
          setDeleting(false);
          setDeleteError("");
        }}
        onConfirm={confirmDelete}
      />
    </DetailLayout>
  );
}
