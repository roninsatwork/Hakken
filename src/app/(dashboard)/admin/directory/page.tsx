"use client";

/**
 * The admin user directory — read-only.
 *
 * Governed by docs/plans/active/user-directory-plan.md.
 *
 * Anthony, 2026-07-31: *"i dont want to add / edit or delete users i want
 * observability."* There is deliberately no control on this page that mutates a
 * user; managing them stays on /admin/users. A test asserts that, because the
 * temptation on a screen like this is one "quick" toggle.
 */

import { usePaginatedQuery, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Users, UserRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { Select } from "@/src/ui/components/screens/Select";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { TABLE_PAGE_SIZE } from "@/src/ui/components/screens/pagination";
import { formatDate } from "@/src/lib/dates";

type RoleFilter = "any" | "USER" | "ADMIN";
type ActivityFilter = "any" | "active7" | "active30" | "dormant" | "never";
type SortBy = "lastLogin" | "loginCount";


/** Relative recency reads faster than a date when scanning for dormancy. */
function relativeDays(timestamp: number | null) {
  if (timestamp === null) return null;
  const days = Math.floor((Date.now() - timestamp) / (24 * 60 * 60 * 1000));
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  return months === 1 ? "1 month ago" : `${months} months ago`;
}

/**
 * One of the directory's filters, on the kit's drop-down chip in the table's own controls box. Each still picks one
 * value, because the directory's read takes one company, one role and one activity band (an activity band can't be
 * ticked with another: the last 7 days sit inside the last 30). The chip always says what it shows.
 */
function FilterSelect({
  label,
  value,
  onChange,
  options,
  disabled = false,
  title,
  changed,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
  disabled?: boolean;
  title?: string;
  /** Drawn grey once it no longer shows everything. */
  changed: boolean;
}) {
  return (
    <span title={title} className="flex">
      <Select
        value={value}
        disabled={disabled}
        onChange={onChange}
        chip={{ label, choice: options.find((option) => option.value === value)?.label ?? "", changed }}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </Select>
    </span>
  );
}

export default function UserDirectoryPage() {
  const t = useTranslations("admin.directory");

  const [searchTerm, setSearchTerm] = useState("");
  const [companyId, setCompanyId] = useState<string>("any");
  // A tick list (AGENTS.md: "Filters are tick lists"); both ticked asks for no role.
  const [roles, setRoles] = useState<string[]>(["USER", "ADMIN"]);
  const [activity, setActivity] = useState<ActivityFilter>("any");
  const [sortBy, setSortBy] = useState<SortBy>("lastLogin");

  const companies = useQuery(api.companies.getCompanies, { mode: "directoryOptions" });

  const searching = searchTerm.trim() !== "";

  const { results, status, loadMore } = usePaginatedQuery(
    api.users.listDirectoryUsers,
    {
      searchTerm: searching ? searchTerm.trim() : undefined,
      companyId: companyId === "any" ? undefined : (companyId as Id<"companies">),
      role: roles.length === 1 ? (roles[0] as Exclude<RoleFilter, "any">) : undefined,
      activity,
      sortBy,
    },
    { initialNumItems: TABLE_PAGE_SIZE }
  );

  // Neither role ticked shows nobody.
  const loading = roles.length > 0 && status === "LoadingFirstPage";
  const people = roles.length === 0 ? [] : results;

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        divider
        icon={<Users className="w-5 h-5" />}
        title={t("title")}
        description={t("description")}
      />

      {searching && (
        <p className="text-[12px] text-muted">{t("filters.sortUnavailable")}</p>
      )}

      <DataTable
        rows={loading ? undefined : people}
        rowKey={(person) => person._id}
        search={{ value: searchTerm, onChange: setSearchTerm, placeholder: t("searchPlaceholder") }}
        filters={
          <>
            {/* One company at a time, as the website picker shows one website: the list is read through the
                company's own index. The same goes for Activity, a period. */}
            <FilterSelect
              label={t("filters.company")}
              value={companyId}
              changed={companyId !== "any"}
              onChange={setCompanyId}
              options={[
                { value: "any", label: t("filters.allCompanies") },
                ...(companies ?? []).map((company: { _id: string; name: string }) => ({
                  value: company._id,
                  label: company.name,
                })),
              ]}
            />
            <TickSelect
              label={t("filters.role")}
              everyWord={t("filters.everyRole")}
              choices={[
                { key: "USER", label: t("filters.roleUser") },
                { key: "ADMIN", label: t("filters.roleAdmin") },
              ]}
              ticked={roles}
              onChange={setRoles}
            />
            <FilterSelect
              label={t("filters.activity")}
              value={activity}
              changed={activity !== "any"}
              onChange={(value) => setActivity(value as ActivityFilter)}
              options={[
                { value: "any", label: t("filters.anyActivity") },
                { value: "active7", label: t("filters.active7") },
                { value: "active30", label: t("filters.active30") },
                { value: "dormant", label: t("filters.dormant") },
                { value: "never", label: t("filters.never") },
              ]}
            />
            {/*
              Convex search indexes support equality filters only, never ranges, so
              a query cannot both full-text search and range-sort. The control is
              disabled with a reason rather than silently ignored.
            */}
            <FilterSelect
              label={t("filters.sortBy")}
              value={sortBy}
              changed={false}
              disabled={searching}
              title={searching ? t("filters.sortUnavailable") : undefined}
              onChange={(value) => setSortBy(value as SortBy)}
              options={[
                { value: "lastLogin", label: t("filters.sortLastLogin") },
                { value: "loginCount", label: t("filters.sortLoginCount") },
              ]}
            />
          </>
        }
        empty={{ icon: <UserRound className="w-6 h-6 text-muted" />, label: t("empty") }}
        /* Was a bare "load more" link centred in its own bar. The house footer
           says how many are showing as well as offering the next page. */
        footer={{
          mode: "loadMore",
          visibleCount: people.length,
          canLoadMore: status === "CanLoadMore",
          isLoading: status === "LoadingMore",
          onLoadMore: () => loadMore(TABLE_PAGE_SIZE),
          labels: { empty: t("empty"), loadMore: t("loadMore") },
        }}
        columns={[
          {
            key: "person",
            header: t("table.person"),
            cell: (person) => (
              <Link href={`/admin/users/${person._id}`} className="flex items-center gap-3">
                {person.image ? (
                  /*
                   * `unoptimized` because an avatar URL can be any host — a
                   * Google photo, a dicebear placeholder, an upload. Routing
                   * those through Next's optimiser means allowlisting every host
                   * a user might arrive with, which is unwinnable.
                   */
                  <Image
                    src={person.image}
                    alt=""
                    width={32}
                    height={32}
                    unoptimized
                    className="h-8 w-8 object-cover"
                  />
                ) : (
                  <span className="grid h-8 w-8 place-items-center border border-line text-[12px] text-muted">
                    {(person.name ?? person.email ?? "?").slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="flex flex-col min-w-0">
                  <span className="text-[13px] text-foreground truncate">
                    {person.name ?? t("table.unnamed")}
                  </span>
                  <span className="text-[12px] text-muted truncate">{person.email}</span>
                </span>
              </Link>
            ),
          },
          {
            key: "company",
            header: t("table.company"),
            cell: (person) => (
              <span className="text-[13px] text-secondary">
                {person.companyName ?? t("table.noCompany")}
              </span>
            ),
          },
          {
            key: "role",
            header: t("table.role"),
            cell: (person) => <span className="text-[13px] text-secondary">{person.role}</span>,
          },
          {
            key: "lastLogin",
            header: t("table.lastLogin"),
            cell: (person) =>
              person.lastLoginAt === null ? (
                /*
                 * "Never" is its own state, not a very old date. Sorting nulls as
                 * ancient timestamps would read as "logged in long ago", which is
                 * a different and more reassuring claim.
                 */
                <StatusLabel tone="neutral">{t("table.never")}</StatusLabel>
              ) : (
                <span className="text-[13px] text-secondary" title={formatDate(person.lastLoginAt)}>
                  {relativeDays(person.lastLoginAt)}
                </span>
              ),
          },
          {
            key: "logins30d",
            header: t("table.logins30d"),
            align: "right",
            cell: (person) => (
              <span className="text-[13px] text-secondary tabular-nums">{person.loginCount30d}</span>
            ),
          },
          {
            key: "joined",
            header: t("table.joined"),
            cell: (person) => (
              <span className="text-[13px] text-secondary">
                {person.createdAt ? formatDate(person.createdAt) : "—"}
              </span>
            ),
          },
        ]}
      />
    </div>
  );
}
