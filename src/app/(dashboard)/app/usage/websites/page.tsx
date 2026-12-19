"use client";

import { useQuery } from "convex/react";
import { useSearchParams } from "next/navigation";
import { Gauge } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { ResearchSection } from "../../keyword-research/_components/ResearchCells";
import { NOT_TIED, UsageFrame } from "../_components/UsageFrame";
import { useStatementTable } from "../_components/StatementTable";
import { relationshipWord, useUsageMonth, useUsageWords } from "../_components/usageWords";

/**
 * Usage → By website (docs/plans/active/usage-for-clients-plan-2026-11-23.md, row 5, board ByWebsite): today's page,
 * its four boxes and filters as they were, with a lean table, one line a row, each opening the charge's own page. The
 * website is picked from Usage's menu: "it shows all the credits consumed in the month by the website itself, so it's
 * a good split to see where the costs are" (Anthony, 2026-11-23).
 */
export default function UsageByWebsitePage() {
  const words = useUsageWords();
  const params = useSearchParams();
  const { month, withMonth } = useUsageMonth();
  const summary = useQuery(api.creditUsage.usageSummary, { month });
  const team = useQuery(api.creditUsage.usageStatementTotals, month ? { month } : {})?.people;

  const websites = summary?.websites ?? [];
  const asked = params.get("website");
  const row = websites.find((item) => (item.website?.websiteId ?? NOT_TIED) === asked) ?? websites[0];
  const key = row ? row.website?.websiteId ?? NOT_TIED : null;
  // What is still being counted, a collection under way, is counted in and said (finish-off-plan.md, item 4).
  const counting = row?.counting ?? 0;
  const credits = (row?.credits ?? 0) + counting;
  const everything = summary ? summary.used + summary.counting : 0;
  const runs = row?.runs ?? 0;
  const people = row?.people ?? 0;

  const table = useStatementTable({
    base: key ? { ...(month ? { month } : {}), chargesOnly: true, website: key } : "skip",
    layout: "website",
    totals: words.t("statement.used", { out: words.number(credits) }),
    filters: ["user", "task"],
    kinds: row?.kinds ?? [],
    websites: [],
    people: team ?? [],
    searchPlaceholder: words.t("byWebsite.search"),
    fileName: "usage-website",
    from: withMonth(`/app/usage/websites${key ? `?website=${key}` : ""}`),
  });

  return (
    <UsageFrame
      current={key ? `website:${key}` : "overview"}
      header={<PageHeader divider icon={<Gauge className="h-6 w-6 text-brand" />} title={words.t("byWebsite.title")} description={words.t("byWebsite.description")} />}
    >
      {summary === null ? <Notice>{words.t("noCompany")}</Notice> : summary && !row ? <Notice>{words.t("nothingYet")}</Notice> : (
        <>
          <ResearchSection
            title={row ? row.website?.host ?? words.t("websites.none") : ""}
            description={row ? (row.website ? relationshipWord(words, row.website) : words.t("byWebsite.notTied")) : ""}
          >
            <FigureRow>
              <Figure
                label={words.t("figures.creditsThisMonthShort")}
                about={words.t("figures.creditsThisMonth")}
                value={summary ? words.number(credits) : "…"}
                detail={summary ? (counting > 0
                  ? words.t("figures.includesCounting", { counting: words.number(counting) })
                  : words.t("figures.shareOfAll", { share: everything ? `${Math.round((credits / everything) * 100)}%` : "–" })) : null}
              />
              <Figure label={words.t("figures.runs")} value={words.number(runs)} detail={people ? words.t("figures.startedBy", { count: people }) : words.t("figures.allScheduled")} />
              <Figure label={words.t("figures.checks")} value={words.number(row?.kinds.length ?? 0)} detail={row?.kinds.map((item) => words.kind(item)).join(", ") ?? null} />
              <Figure label={words.t("figures.eachRun")} value={runs ? words.number(Math.round((credits - counting) / runs)) : "–"} detail={words.t("figures.eachRunDetail")} />
            </FigureRow>
          </ResearchSection>
          <DataTable {...table} footer={table.footer} />
        </>
      )}
    </UsageFrame>
  );
}
