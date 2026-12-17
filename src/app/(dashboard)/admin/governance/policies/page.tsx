"use client";

import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { ScrollText } from "lucide-react";
import { useTranslations } from "next-intl";

import { api } from "@/convex/_generated/api";
import {
  filterPolicies,
  isUnnamed,
  scopeOf,
  sortPolicies,
  type PolicyPriority,
  type PolicyScope,
} from "@/convex/governancePolicyService";
import { Button } from "@/src/ui/components/screens/Button";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TABLE_PAGE_SIZE, paginateItems } from "@/src/ui/components/screens/pagination";

/**
 * Every rule currently governing what the AI may do, as a record.
 *
 * Read-only on purpose, and the duplication with the AI Instructions screen is
 * the point rather than an oversight. A compliance officer needs to see what is
 * in force; an AI administrator needs to change it. They are different people
 * asking different questions, and a single screen serving both ends up serving
 * neither — so this one lists and the other one edits.
 *
 * It listed and did nothing else: no way to search it, narrow it or page
 * through it, and a second table built inside the standard shell's own, which
 * is why it never matched the rest of the section. Now it is the same table
 * every other admin screen uses.
 *
 * See docs/plans/active/governance-and-trust-plan.md.
 */

const PRIORITIES: PolicyPriority[] = ["CRITICAL", "HIGH", "NORMAL", "LOW"];
const SCOPES: PolicyScope[] = ["EVERYWHERE", "WORKSPACE", "AGENT"];

export default function GovernancePoliciesPage() {
  const t = useTranslations("admin.governance.policies");
  const rules = useQuery(api.aiRules.getRules, {});

  const [search, setSearch] = useState("");
  // Tick lists, every choice ticked to start (AGENTS.md: "Filters are tick lists").
  const [priorities, setPriorities] = useState<string[]>(PRIORITIES);
  const [scopes, setScopes] = useState<string[]>(SCOPES);
  const [page, setPage] = useState(1);

  const active = useMemo(() => rules?.filter((rule) => rule.isActive), [rules]);

  const visible = useMemo(
    () =>
      active
        ? sortPolicies(
            filterPolicies(active, { search, priority: "ALL", scope: "ALL" }).filter(
              (rule) => priorities.includes(rule.priority) && scopes.includes(scopeOf(rule)),
            ),
          )
        : [],
    [active, search, priorities, scopes],
  );

  // Narrowing the list moves the reader back to the front of it.
  const narrow = <T,>(apply: () => T) => {
    setPage(1);
    return apply();
  };

  const paged = paginateItems(visible, page, TABLE_PAGE_SIZE);
  const filtering = search.trim() !== "" || priorities.length !== PRIORITIES.length || scopes.length !== SCOPES.length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        divider
        icon={<ScrollText className="w-6 h-6 text-brand" />}
        title={t("title")}
        description={t("description")}
      />

      <DataTable
        rows={active === undefined ? undefined : paged.items}
        rowKey={(rule) => rule._id}
        search={{
          value: search,
          onChange: (value) => narrow(() => setSearch(value)),
          placeholder: t("searchPlaceholder"),
        }}
        filters={
          <>
            <TickSelect
              label={t("filters.priorityLabel")}
              everyWord={t("filters.everyPriority")}
              choices={PRIORITIES.map((key) => ({ key, label: t(`priority.${key}`) }))}
              ticked={priorities}
              onChange={(next) => narrow(() => setPriorities(next))}
            />
            <TickSelect
              label={t("filters.scopeLabel")}
              everyWord={t("filters.everyScope")}
              choices={SCOPES.map((key) => ({ key, label: t(`scope.${key}`) }))}
              ticked={scopes}
              onChange={(next) => narrow(() => setScopes(next))}
            />

            {filtering ? (
              <Button
                variant="ghost"
                onClick={() =>
                  narrow(() => {
                    setSearch("");
                    setPriorities(PRIORITIES);
                    setScopes(SCOPES);
                  })
                }
                className="px-3 py-1.5 font-normal"
              >
                {t("filters.clear")}
              </Button>
            ) : null}
          </>
        }
        /* Nothing matched and nothing exists are different answers. */
        empty={{
          icon: <ScrollText className="w-5 h-5" />,
          label: filtering ? t("noMatches") : t("empty"),
        }}
        footer={{
          mode: "paged",
          page: paged.page,
          totalPages: paged.totalPages,
          totalCount: paged.totalItems,
          pageSize: paged.pageSize,
          isLoading: active === undefined,
          onPageChange: setPage,
          labels: {
            previous: t("pagination.previous"),
            next: t("pagination.next"),
            empty: filtering ? t("noMatches") : t("empty"),
            page: (current, total) => t("pagination.page", { page: current, total }),
            showing: (start, end, total) => t("pagination.showing", { start, end, total }),
          },
        }}
        columns={[
          {
            key: "name",
            header: t("table.name"),
            className: "max-w-[240px]",
            cell: (rule) => (
              <>
                {isUnnamed(rule) ? (
                  /* An unnamed rule is not a display problem to paper over — a
                     critical rule governing everything that nobody has named is
                     a small governance gap of its own. */
                  <span className="block text-[13px] font-medium text-warning">
                    {t("table.unnamed")}
                  </span>
                ) : (
                  <span className="block text-[13px] font-medium text-foreground">{rule.name}</span>
                )}
                <span className="mt-0.5 block truncate text-[12px] text-muted">{rule.trigger}</span>
              </>
            ),
          },
          {
            key: "applies",
            header: t("table.applies"),
            /* Said in words rather than as a scope code, because the reader
               here is not the person who set it up. */
            cell: (rule) => (
              <span className="text-[12px] text-secondary">{t(`scope.${scopeOf(rule)}`)}</span>
            ),
          },
          {
            key: "priority",
            header: t("table.priority"),
            /* Only a critical rule is flagged; the other priorities have
               nothing to say beyond their word. */
            cell: (rule) => (
              <StatusLabel tone={rule.priority === "CRITICAL" ? "warning" : "neutral"}>
                {t(`priority.${rule.priority}`)}
              </StatusLabel>
            ),
          },
          {
            key: "instruction",
            header: t("table.instruction"),
            className: "max-w-[380px]",
            cell: (rule) => (
              <span className="line-clamp-2 text-[12px] text-secondary">{rule.instruction}</span>
            ),
          },
        ]}
      />
    </div>
  );
}
