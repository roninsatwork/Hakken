"use client";

import { useQuery } from "convex/react";
import { Gauge } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { NOT_TIED, UsageFrame } from "../_components/UsageFrame";
import { useStatementTable } from "../_components/StatementTable";
import { useUsageMonth, useUsageWords } from "../_components/usageWords";

/**
 * Usage → Statement (docs/plans/active/usage-credits-plan.md, board Statement; usage-for-clients-plan-2026-11-23.md,
 * row 2): every credit in and out in a month, like a bank statement — the balance it opened with, every line in date
 * order with the balance after it, and the balance now. "I am happy with the statement layout", then "it needs to be
 * inside the new secondary nav", then "one line per table and move stuff to a detail page" (Anthony, 2026-11-23): each
 * line opens its own page. Its lines come a page at a time and its figures from the month's batches and balances, so
 * a month of any length reads whole (finish-off-plan.md, item 10).
 */
export default function UsageStatementPage() {
  const words = useUsageWords();
  const { month, withMonth } = useUsageMonth();
  const totals = useQuery(api.creditUsage.usageStatementTotals, month ? { month } : {});
  // The month's kinds of work and websites, for the filters.
  const summary = useQuery(api.creditUsage.usageSummary, { month });
  const loading = totals === undefined;
  const into = totals ? totals.planIn + totals.otherIn : 0;
  const out = totals ? totals.used + totals.ended : 0;
  const table = useStatementTable({
    base: month ? { month } : {},
    layout: "statement",
    opening: totals?.opening,
    closing: totals?.closing,
    totals: totals ? words.t("statement.totals", { out: words.number(out), in: words.number(into) }) : null,
    filters: ["task", "website", "user"],
    kinds: summary?.kinds.map((row) => row.kind) ?? [],
    websites: summary?.websites.map((row) => ({ key: row.website?.websiteId ?? NOT_TIED, host: row.website?.host ?? words.t("websites.none") })) ?? [],
    people: totals?.people ?? [],
    searchPlaceholder: words.t("statement.search"),
    fileName: `statement-${totals?.month ?? "month"}`,
    from: withMonth("/app/usage/statement"),
  });

  return (
    <UsageFrame
      current="statement"
      header={<PageHeader divider icon={<Gauge className="h-6 w-6 text-brand" />} title={words.t("statement.title")} description={words.t("statement.description")} />}
    >
      {totals === null ? <Notice>{words.t("noCompany")}</Notice> : (
        <>
          <FigureRow>
            <Figure label={words.t("statement.figures.opening")} value={loading ? "…" : words.number(totals.opening)} detail={words.t("statement.figures.openingDetail")} />
            <Figure label={words.t("statement.figures.in")} value={loading ? "…" : words.number(into)} detail={loading ? null : words.t("statement.figures.inDetail", { plan: words.number(totals.planIn), other: words.number(totals.otherIn) })} />
            <Figure label={words.t("statement.figures.out")} value={loading ? "…" : words.number(out)} detail={loading ? null : words.t("statement.figures.outDetail", { used: words.number(totals.used), ended: words.number(totals.ended) })} />
            <Figure
              emphasis
              label={words.t("statement.figures.closing")}
              value={loading ? "…" : words.number(totals.closing)}
              // A collection under way: what it has counted so far is not out of the balance yet (finish-off-plan.md, item 4).
              detail={!loading && totals.counting > 0 ? words.t("statement.figures.closingCounting", { counting: words.number(totals.counting) }) : words.t("statement.figures.closingDetail")}
            />
          </FigureRow>
          <DataTable {...table} footer={table.footer} />
        </>
      )}
    </UsageFrame>
  );
}
