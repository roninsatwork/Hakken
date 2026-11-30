"use client";

import { useQuery } from "convex/react";
import { useSearchParams } from "next/navigation";
import { Gauge } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { CreditKind, CreditSection } from "@/convex/creditKinds";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { ResearchSection } from "../../keyword-research/_components/ResearchCells";
import { NOT_TIED, UsageFrame } from "../_components/UsageFrame";
import { useStatementTable } from "../_components/StatementTable";
import { EYE_SECTIONS, sectionOfKind } from "../_components/usageNames";
import { CREDIT_KIND_ORDER, useUsageMonth, useUsageWords } from "../_components/usageWords";

/**
 * Usage → By work (docs/plans/active/usage-for-clients-plan-2026-11-23.md, row 4, board ByWork): one section's month,
 * picked from Usage's menu, by the names the client knows from their own menu ("insights - visibility, search console
 * and google analytics"): its credits out of the month's, what it did, and every charge for it, one line each.
 *
 * An old address (`?kind=rankings`) lands on the section that kind of work counts under.
 */
export default function UsageByWorkPage() {
  const words = useUsageWords();
  const params = useSearchParams();
  const { month, withMonth } = useUsageMonth();
  const summary = useQuery(api.creditUsage.usageSummary, { month });
  const team = useQuery(api.creditUsage.usageStatementTotals, month ? { month } : {})?.people;

  const sections = summary?.sections ?? [];
  const asked = (params.get("section") as CreditSection | null) ?? (() => {
    const kind = params.get("kind") as CreditKind | null;
    return kind && CREDIT_KIND_ORDER.includes(kind) ? sectionOfKind(kind) : null;
  })();
  const row = sections.find((item) => item.section === asked) ?? sections[0];
  const section = row?.section ?? null;
  const eye = section !== null && EYE_SECTIONS.has(section);
  const credits = row ? row.credits + row.counting : 0;
  const everything = summary ? summary.used + summary.counting : 0;
  const monthName = summary ? words.monthName(summary.month) : "";
  const here = withMonth(`/app/usage/work${section ? `?section=${section}` : ""}`);

  const table = useStatementTable({
    base: section ? { ...(month ? { month } : {}), chargesOnly: true, section } : "skip",
    layout: "work",
    totals: words.t("statement.used", { out: words.number(credits) }),
    filters: ["user", "website"],
    kinds: [],
    websites: (summary?.websites ?? []).map((item) => ({ key: item.website?.websiteId ?? NOT_TIED, host: item.website?.host ?? words.t("websites.none") })),
    people: team ?? [],
    searchPlaceholder: eye ? words.t("byWork.searchPage") : words.t("byWork.search"),
    fileName: `usage-${section ?? "work"}`,
    nameHeader: eye ? words.t("byWork.page") : words.t("byWork.whatFor"),
    from: here,
  });

  return (
    <UsageFrame
      current={section ? `section:${section}` : "overview"}
      header={<PageHeader divider icon={<Gauge className="h-6 w-6 text-brand" />} title={words.t("menu.byWork")} description={words.t("byWork.pick")} />}
    >
      {summary === null ? <Notice>{words.t("noCompany")}</Notice> : summary && !row ? <Notice>{words.t("nothingYet")}</Notice> : (
        <>
          <ResearchSection title={section ? words.section(section) : ""} description={section ? words.t(`sectionAbout.${section}`, { platformName: words.platformName }) : ""}>
            <FigureRow columns={2}>
              <Figure
                label={words.t("overview.used", { month: monthName })}
                value={summary ? words.number(credits) : "…"}
                detail={summary ? (row && row.counting > 0
                  ? words.t("figures.includesCounting", { counting: words.number(row.counting) })
                  : words.t("byWork.outOf", { credits: words.number(everything) })) : null}
              />
              {eye ? (
                <Figure label={words.t("byWork.presses")} value={row ? words.number(row.runs) : "…"} detail={row ? words.t("byWork.onPages", { count: row.pages }) : null} />
              ) : (
                <Figure
                  label={section ? words.t(`byWork.did.${section}`) : ""}
                  value={row ? words.number(row.runs) : "…"}
                  detail={row && row.runs > 0 ? words.t("byWork.each", { credits: Math.round(row.credits / row.runs) }) : null}
                />
              )}
            </FigureRow>
          </ResearchSection>
          <DataTable {...table} footer={table.footer} />
        </>
      )}
    </UsageFrame>
  );
}
