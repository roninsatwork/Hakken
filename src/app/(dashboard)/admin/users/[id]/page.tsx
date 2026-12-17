"use client";

import { Select } from "@/src/ui/components/screens/Select";
import { formatCountFigure, formatUsdFigure } from "@/src/lib/figureFormat";
import { useQuery, usePaginatedQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { User, ShieldCheck, ShieldAlert, Loader2, MessageSquare, MonitorSmartphone, MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { useState } from "react";
import Image from "next/image";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { toneForStatus } from "@/src/ui/components/screens/statusTone";
import { BackRow, DetailHeader } from "@/src/ui/components/screens/PageHeader";

import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { FieldLabel } from "@/src/ui/components/screens/SettingsCard";
import { usePagedRows } from "@/src/hooks/usePagedRows";
import { TABLE_PAGE_SIZE } from "@/src/ui/components/screens/pagination";
import { formatDate, formatDateTime } from "@/src/lib/dates";
import { describeDevice } from "@/src/lib/devices";
import { IncompleteFiguresNotice } from "@/src/ui/components/screens/IncompleteFiguresNotice";

export default function UserProfilePage() {
  const params = useParams();
  const userId = params.id as Id<"users">;

  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState<"logins" | "costs">("logins");
  const t = useTranslations('admin.users.profilePage');

  const { results: logins, status, loadMore } = usePaginatedQuery(
    api.users.getUserLogins,
    { userId, searchTerm },
    { initialNumItems: TABLE_PAGE_SIZE }
  );

  const pagedLogins = usePagedRows(logins, {
    canLoadMore: status === "CanLoadMore",
    loadMore,
    resetKey: searchTerm,
  });

  // Assume user exists for the deep link
  const user = useQuery(api.users.getUserById, { id: userId });

  if (user === undefined) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <Loader2 className="h-6 w-6 animate-spin text-muted" />
      </div>
    );
  }

  if (user === null) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] gap-4">
        <ShieldAlert className="h-[22px] w-[22px] text-muted" aria-hidden="true" />
        <h2 className="text-[15px] font-semibold text-foreground">{t('userNotFound')}</h2>
        <BackRow label={t('returnToDirectory')} href="/admin/users" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 pb-8 relative z-10">

      {/* Header Section */}
      <DetailHeader
        back={{ label: t('backToDirectory'), href: "/admin/users" }}
        icon={<User className="w-6 h-6 text-brand" />}
        title={t('title')}
        description={t('description')}
      />

      {/* Profile Info Grid */}
      <div className="w-full mt-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-x-12 gap-y-8 w-full">

          <div className="flex flex-col gap-1.5 w-full">
            <FieldLabel>{t('fields.fullName')}</FieldLabel>
            <div className="text-[15px] font-medium text-foreground flex items-center">
              {user.name || t('fields.unnamed')}
            </div>
          </div>

          <div className="flex flex-col gap-1.5 w-full">
            <div className="flex items-center justify-between">
              <FieldLabel>{t('fields.communications')}</FieldLabel>
              <StatusLabel tone="success">{t('fields.verified')}</StatusLabel>
            </div>
            <div className="text-[15px] text-foreground flex items-center">
              {user.email || t('fields.noEmail')}
            </div>
          </div>

          <div className="flex flex-col gap-1.5 w-full">
            <FieldLabel>{t('fields.systemRole')}</FieldLabel>
            <div className="flex items-center gap-2 text-foreground">
              {user.role === 'ADMIN' ? <ShieldCheck className="w-4 h-4 text-brand" /> : <User className="w-4 h-4 text-foreground/70" />}
              <span className="text-[13px] font-medium">{user.role || 'USER'}</span>
            </div>
          </div>

          <div className="flex flex-col gap-1.5 w-full">
            <FieldLabel>{t('fields.profilePhoto')}</FieldLabel>
            <div className="flex items-center gap-4 w-full h-full">
              {user.image ? (
                <Image
                  src={user.image}
                  alt={user.name ?? user.email ?? t('fields.profilePhoto')}
                  width={44}
                  height={44}
                  unoptimized
                  className="h-11 w-11 shrink-0 border border-line object-cover"
                />
              ) : (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center border border-dashed border-line-control">
                  <User className="w-5 h-5 text-muted" />
                </div>
              )}
              <div className="flex flex-col items-start gap-1">
                <span className="text-[13px] font-medium text-foreground">{t('fields.currentAvatar')}</span>
                <p className="text-[11px] text-secondary">{t('fields.avatarDesc')}</p>
              </div>
            </div>
          </div>

        </div>
      </div>

      {/* Which list to show: a drop-down that names it, never a row of tabs (AGENTS.md, "No view switches"). */}
      <Select
        value={activeTab}
        onChange={(next) => setActiveTab(next as "logins" | "costs")}
        className="self-start mt-6"
        chip={{ label: t('tabs.show'), choice: activeTab === "logins" ? t('tabs.security') : t('tabs.aiCosts'), changed: false }}
      >
        <option value="logins">{t('tabs.security')}</option>
        <option value="costs">{t('tabs.aiCosts')}</option>
      </Select>

      {activeTab === "logins" && (
        <div className="w-full flex flex-col gap-4 mt-4">
          {/* Recent Login Activity */}
          <div className="flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-[15px] font-medium text-foreground tracking-wide">{t('logins.title')}</h3>
                <p className="text-[12px] text-secondary mt-0.5">{t('logins.description')}</p>
              </div>
            </div>

            <div>
              <h3 className="text-[14px] font-medium text-foreground tracking-wide">{t('usageLog')}</h3>
              <p className="text-[12px] text-secondary mt-0.5">{t('usageLogDesc')}</p>
            </div>

            <DataTable
              search={{ value: searchTerm, onChange: setSearchTerm, placeholder: t('logins.searchPlaceholder') }}
              rows={status === "LoadingFirstPage" ? undefined : pagedLogins.pageRows}
              rowKey={(login) => login._id}
              variant="panel"
              headerVariant="strip"
              empty={{ icon: <MonitorSmartphone className="w-8 h-8 text-muted/30" />, label: t('logins.empty') }}
              footer={{
                mode: "paged",
                page: pagedLogins.page,
                totalPages: pagedLogins.totalPages,
                totalCount: pagedLogins.loadedCount,
                pageSize: pagedLogins.pageSize,
                isLoading: status === "LoadingMore" || status === "LoadingFirstPage",
                onPageChange: pagedLogins.goToPage,
                labels: { empty: t('logins.empty') },
              }}
              columns={[
                {
                  key: "device",
                  header: t('logins.table.device'),
                  cell: (login) => (
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center border border-line">
                        <MonitorSmartphone className="w-4 h-4 text-foreground/70" />
                      </div>
                      {/* The raw browser string stays in the tooltip as evidence;
                          the row shows what a person can read. */}
                      <span
                        className="text-[13px] font-medium text-foreground tracking-wide"
                        title={login.device}
                      >
                        {describeDevice(login.device)}
                      </span>
                    </div>
                  ),
                },
                {
                  key: "location",
                  header: t('logins.table.location'),
                  cell: (login) => (
                    <div className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-secondary" />
                      <div className="flex flex-col">
                        <span className="text-[13px] text-foreground">{login.location}</span>
                        <span className="text-[11px] font-mono text-muted">{login.ip}</span>
                      </div>
                    </div>
                  ),
                },
                {
                  key: "status",
                  header: t('logins.table.status'),
                  cell: (login) => (
                    // The word carries the answer; the tick or crossed circle beside
                    // it differs in shape as well as colour, so a red/green
                    // colour-blind reader still tells them apart.
                    <StatusLabel tone={toneForStatus(login.status)}>{login.status}</StatusLabel>
                  ),
                },
                {
                  key: "timestamp",
                  header: t('logins.table.timestamp'),
                  align: "right",
                  cell: (login) => (
                    <span className="text-[12px] text-secondary tracking-wide">
                      {formatDateTime(login.timestamp, {
                        options: { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' },
                      })}
                    </span>
                  ),
                },
              ]}
            />
          </div>
        </div>
      )}

      {activeTab === "costs" && (
        <AIUserCosts userId={userId} />
      )}

    </div>
  );
}

function AIUserCosts({ userId }: { userId: Id<"users"> }) {
  const [searchTerm, setSearchTerm] = useState("");
  const t = useTranslations("admin.users.profilePage.costs");

  const costs = useQuery(api.analytics.getUserCostOverview, { userId });
  const { results: costThreads, status: costThreadStatus, loadMore: loadMoreCostThreads } = usePaginatedQuery(
    api.analytics.getUserCostThreads,
    { userId },
    { initialNumItems: TABLE_PAGE_SIZE }
  );

  const filteredThreads = costThreads.filter((thread) =>
    thread.title.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Above the early return: a hook cannot sit behind a condition, or React
  // loses track of which state belongs to which call between renders.
  const pagedThreads = usePagedRows(filteredThreads, {
    canLoadMore: costThreadStatus === "CanLoadMore",
    loadMore: loadMoreCostThreads,
    resetKey: searchTerm,
  });

  if (costs === undefined || costThreadStatus === "LoadingFirstPage") {
    return (
      <div className="flex justify-center p-8 w-full mt-4">
        <Loader2 className="w-5 h-5 animate-spin text-secondary opacity-50" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 mt-4 w-full">
      <IncompleteFiguresNotice coverage={costs?.coverage} />
      <FigureRow columns={2}>
        <Figure label={t('grossCost')} value={formatUsdFigure(costs.totalCostUsd)} />
        <Figure
          label={t('totalTokens')}
          value={formatCountFigure(costs.totalTokens)}
          // How the tokens split between what was sent and what came back, the numbers in the numbers' face.
          detail={
            <span className="text-secondary">
              {t.rich('tokensSplit', {
                input: Number(costs.totalInputTokens ?? 0).toLocaleString(),
                output: Number(costs.totalOutputTokens ?? 0).toLocaleString(),
                n: (chunks) => <span className="font-mono text-foreground">{chunks}</span>,
              })}
            </span>
          }
        />
      </FigureRow>

      <DataTable
        rows={pagedThreads.pageRows}
        rowKey={(thread) => thread.threadId}
        variant="panel"
        headerVariant="strip"
        className="mt-2"

              search={{ value: searchTerm, onChange: setSearchTerm, placeholder: t('searchPlaceholder') }}
        empty={{
          icon: <MessageSquare className="w-8 h-8 text-muted/30" />,
          label: costThreads.length === 0 ? t('empty') : t('noMatch'),
        }}
        footer={{
          mode: "paged",
          page: pagedThreads.page,
          totalPages: pagedThreads.totalPages,
          totalCount: pagedThreads.loadedCount,
          pageSize: pagedThreads.pageSize,
          isLoading: costThreadStatus === "LoadingMore",
          onPageChange: pagedThreads.goToPage,
          labels: { next: t('pagination.next') },
        }}
        columns={[
          {
            key: "conversation",
            header: t('table.conversation'),
            cell: (thread) => (
              <span className="text-[13px] font-medium text-foreground">{thread.title}</span>
            ),
          },
          {
            key: "date",
            header: t('table.date'),
            cell: (thread) => (
              <span className="text-[13px] text-secondary">
                {formatDate(thread.createdAt, { options: { month: 'short', day: 'numeric', year: 'numeric' } })}
              </span>
            ),
          },
          {
            key: "messages",
            header: t('table.messages'),
            cell: (thread) => <span className="text-[13px] text-secondary">{thread.messageCount}</span>,
          },
          {
            key: "tokens",
            header: t('table.tokens'),
            cell: (thread) => (
              <span className="text-[13px] text-secondary">{thread.threadTokens.toLocaleString()}</span>
            ),
          },
          {
            key: "cost",
            header: t('table.cost'),
            align: "right",
            cell: (thread) => (
              <span className="text-[13px] font-medium text-brand">${thread.costUsd.toFixed(4)}</span>
            ),
          },
        ]}
      />
    </div>
  );
}
