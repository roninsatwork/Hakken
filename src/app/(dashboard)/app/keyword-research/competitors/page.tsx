"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Globe, TextSearch } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { competitorsEye } from "@/convex/utils/sees/eyeData/keywordResearch";
import { competitorStartSees } from "@/convex/utils/sees/research";
import type { Id } from "@/convex/_generated/dataModel";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { Select } from "@/src/ui/components/screens/Select";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { CUT_COLUMN, RecordLinkCell } from "../../sites/_components/SiteCells";
import { MarkedHost } from "../../sites/_components/SiteMark";
import { useSitePager } from "../../sites/_components/useSitePagedTable";
import { useSiteSearch } from "../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../sites/_components/useSiteSort";
import { competitorHref, useCompetitorStarts } from "../_components/CompetitorStarts";
import { ResearchFrame } from "../_components/ResearchFrame";
import { FigureCell } from "../_components/ResearchCells";
import { ResearchSees } from "../_components/ResearchSees";

type Starts = NonNullable<FunctionReturnType<typeof api.keywordResearchCompetitors.competitorStarts>>;
type Row = Starts["rivals"][number];

/** Competitors' order: the biggest content gap first, as it opens; a name A to Z; the most of each figure. */
const SORTS: SiteSortColumns<Row, "host" | "gap" | "ranksFor" | "traffic"> = {
  host: { value: (row) => row.host, first: "asc" },
  gap: { value: (row) => row.gap, first: "desc" },
  ranksFor: { value: (row) => row.ranksFor, first: "desc" },
  traffic: { value: (row) => row.gapTraffic, first: "desc" },
};

/**
 * Keyword research → Competitors (board Tracked2 of keyword-research-four-pages-plan-2026-12-03.md): each competitor
 * of the website, with its content gap, its organic keywords and the visits its gap brings it. Each opens the competitor's own page. What Hakken sees reads the competitor with the biggest gap. Read from what Visibility already holds, so nothing is bought. A
 * company with more than one website picks which one, as Look up's chip does.
 */
export default function CompetitorsPage() {
  const t = useTranslations("keywordResearch");
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const setup = useQuery(api.keywordResearch.researchSetup, {});
  const asked = params.get("site");
  const website = setup?.websites.find((entry) => entry.siteId === asked) ?? setup?.websites[0] ?? null;
  const siteId = (website?.siteId ?? null) as Id<"companyWebsites"> | null;
  const starts = useCompetitorStarts(siteId);
  // What Hakken sees: the competitor with the biggest content gap, read as its own page reads it.
  const biggest = starts && !starts.preparing ? [...starts.rivals].sort((left, right) => (right.gap ?? -1) - (left.gap ?? -1))[0] ?? null : null;
  const biggestGap = useQuery(api.keywordResearchCompetitors.competitorGap, siteId && biggest ? { siteId, rivalSiteId: biggest.rivalSiteId } : "skip");
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const all: Row[] | undefined = starts === undefined || starts.preparing ? undefined : starts.rivals;
  const found = all?.filter((row) => !matches || matches(row.host));
  const { rows, tableSort } = useSiteSortedList(found, SORTS, { opening: "gap", name: (row) => row.host });
  const page = useSitePager(rows);
  const host = website?.host ?? "";
  const pick = (next: string) => {
    const search = new URLSearchParams(params.toString());
    search.set("site", next);
    router.replace(`${pathname}?${search.toString()}`);
  };

  return (
    <ResearchFrame
      current="competitors"
      header={
        <PageHeader
          divider
          icon={<TextSearch className="h-6 w-6 text-brand" />}
          title={t("competitors.title")}
          description={t("competitors.description", { host })}
          action={setup && setup.websites.length > 1 && siteId ? (
            <Select value={siteId} onChange={pick} chip={{ label: t("lookUp.yourWebsite"), choice: host }} aria-label={t("lookUp.yourWebsite")}>
              {setup.websites.map((entry) => <option key={entry.siteId} value={entry.siteId}>{entry.host}</option>)}
            </Select>
          ) : null}
        />
      }
    >
      <ResearchSees
        screen="competitor"
        seen={biggestGap ? competitorStartSees(biggestGap, siteId) : null}
        eye="competitors"
        data={starts ? competitorsEye({ preparing: starts.preparing, rivals: rows ?? starts.rivals }, website?.host ?? null) : undefined}
        siteId={siteId}
      />
      <DataTable
        rows={page.pageRows}
        rowKey={(row) => row.rivalSiteId}
        onRowClick={(row) => siteId && router.push(competitorHref(row.rivalSiteId, siteId))}
        search={{ value: search, onChange: setSearch, placeholder: t("competitors.search") }}
        cardHeader={<TableBar footer={page.footer} noun="websites" />}
        empty={{ icon: <Globe className="h-8 w-8 text-muted/30" />, label: settled ? t("past.noMatch") : t("start.noRivals", { host }) }}
        footer={page.footer}
        sort={tableSort}
        columns={[
          {
            key: "host",
            header: t("columns.competitor"),
            sortable: true,
            className: `${CUT_COLUMN.first} min-w-[160px]`,
            cell: (row) => (
              <RecordLinkCell href={siteId ? competitorHref(row.rivalSiteId, siteId) : "#"} hover={row.host}>
                <MarkedHost host={row.host} owned={false} iconUrl={row.iconUrl} />
              </RecordLinkCell>
            ),
          },
          { key: "gap", header: <span title={t("columns.gapHover")}>{t("columns.gap")}</span>, align: "right", sortable: true, cell: (row) => <FigureCell value={row.gap} /> },
          { key: "ranksFor", header: <span title={t("columns.organicKeywordsHover")}>{t("columns.keywords")}</span>, align: "right", sortable: true, cell: (row) => <FigureCell value={row.ranksFor} /> },
          { key: "traffic", header: <span title={t("columns.gapTrafficHover")}>{t("columns.traffic")}</span>, align: "right", sortable: true, cell: (row) => <FigureCell value={row.gapTraffic} /> },
        ]}
      />
    </ResearchFrame>
  );
}
