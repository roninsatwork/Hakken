"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { resultsSees } from "@/convex/utils/sees/research";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { NoFigure } from "@/src/ui/components/screens/NoFigure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { CUT_COLUMN, PageLinkCell } from "../../../sites/_components/SiteCells";
import { ListDownload } from "../../../sites/_components/SiteDownloads";
import { MarkedHost } from "../../../sites/_components/SiteMark";
import { formatNumber, formatVisits } from "../../../sites/_components/siteFormat";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { useSiteSearch } from "../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../sites/_components/useSiteSort";
import { KeywordPills, headerDay, keywordBack } from "../../_components/KeywordPills";
import { ResearchFrame } from "../../_components/ResearchFrame";
import { LookupState } from "../../_components/LookupState";
import { FigureCell, OneLine, useProblemWords } from "../../_components/ResearchCells";
import { ResearchSees } from "../../_components/ResearchSees";
import { WhereYouAre } from "../../_components/WhereYouAre";
import { pageRankOf, readableAddress } from "../../_components/researchWords";
import { resultHref, useLookupId, useLookupOverview, type LookupOverview } from "../../_components/useLookup";

type Results = NonNullable<FunctionReturnType<typeof api.keywordResearch.lookupResults>>;
type Row = Results["rows"][number];

/** The order Google gave, as it opens; then the strongest, the most linked, visited and ranking first. */
const SORTS: SiteSortColumns<Row, "position" | "rank" | "domains" | "traffic" | "keywords"> = {
  position: { value: (row) => row.position, first: "asc" },
  rank: { value: (row) => row.strength, first: "desc" },
  domains: { value: (row) => row.linkingSites, first: "desc" },
  traffic: { value: (row) => row.visits, first: "desc" },
  keywords: { value: (row) => row.keywords, first: "desc" },
};
const urlOf = (row: Row) => row.url;
/** Whose a result is, as the Who tick list names it. */
const WHO_CHOICES = ["you", "rivals", "others"] as const;
const whoOf = (row: Row) => (row.who === "YOU" ? "you" : row.who === "RIVAL" ? "rivals" : "others");
/** A result's classification, by its address: Sites' own page kinds, with "Other" where the address doesn't say. */
const classOf = (row: Row) => row.kind ?? "OTHER";

/**
 * Google's results (board Results2 of keyword-research-four-pages-plan-2026-12-03.md; Anthony, 3 December 2026: "just
 * build it"): in the keyword's header, four boxes (where the website was, its competitors in the top ten, the strongest
 * page and the top ten's traffic added up), then the top ten in Google's order with each page's Page rank, referring
 * domains, traffic and keywords, each row opening the result's own page, then where the website and its competitors are
 * in the top 100. Opening it the first time buys the top ten's figures (`openResults`); the table fills in as they arrive.
 */
export default function LookupResultsPage() {
  const t = useTranslations("keywordResearch.results");
  const tk = useTranslations("keywordResearch");
  const tp = useTranslations("keywordResearch.page");
  const tt = useTranslations("sites.common.pageTypes");
  const problemWords = useProblemWords();
  const router = useRouter();
  const lookupId = useLookupId();
  const lookup = useLookupOverview();
  const results = useQuery(api.keywordResearch.lookupResults, { lookupId });
  const setup = useQuery(api.keywordResearch.researchSetup, {});
  const openResults = useMutation(api.keywordResearch.openResults);
  const { run } = useAdminAction({ scope: "keyword-research-results" });
  const [search, setSearch, settled] = useSiteSearch();
  const [whoLeftOut, setWhoLeftOut] = useState<string[]>([]);
  const [classesLeftOut, setClassesLeftOut] = useState<string[]>([]);

  // Opened: the top ten's strength, linking websites and top keyword are bought
  // the first time, and again once older than the company's days. Once a lookup.
  const opened = useRef<string | null>(null);
  const ready = lookup?.state === "READY" && lookup.canLookUp;
  useEffect(() => {
    if (!ready || opened.current === lookupId) return;
    opened.current = lookupId;
    void run(() => openResults({ lookupId }), { fallbackMessage: t("openFailed") });
  }, [ready, lookupId, openResults, run, t]);

  const measured = Boolean(lookup?.forWebsite);
  const matches = wordStartMatcher(settled.toLowerCase());
  const found = results?.rows.filter((row) => {
    if (matches && !matches(readableAddress(row.url), row.title)) return false;
    if (measured && whoLeftOut.includes(whoOf(row))) return false;
    return !classesLeftOut.includes(classOf(row));
  });
  const { rows: sorted, tableSort } = useSiteSortedList(found, SORTS, { opening: "position", name: urlOf });
  const paged = useSitePager(sorted);
  if (!lookup) return null;

  const rows = results?.rows ?? [];
  const classes = [...new Set(rows.map(classOf))];
  const className = (key: string) => (tt.has(key) ? tt(key) : tt("OTHER"));
  const iconOf = (domain: string) => results?.beyond.find((row) => row.domain === domain)?.iconUrl ?? null;
  const note = setup && lookup.canLookUp ? tp("costNote", { credits: setup.creditsPerKeyword, days: setup.limits.reuseDays }) : undefined;

  return (
    <ResearchFrame
      current="past"
      header={
        <DetailHeader
          back={keywordBack(lookup)}
          icon={<Search className="h-6 w-6 text-brand" />}
          title={t("title")}
          description={results?.from ? t("descriptionFrom", { city: results.from, keyword: lookup.keyword }) : t("description", { keyword: lookup.keyword })}
          pills={<><KeywordPills lookup={lookup} />{results?.checkedAt ? <TagLabel>{tp("checkedOn", { day: headerDay(results.checkedAt) })}</TagLabel> : null}</>}
        />
      }
    >
      <ResearchSees screen="results" seen={results ? resultsSees(results) : results} />
      {results?.sample ? <Notice>{tk("sample")}</Notice> : null}
      {lookup.state !== "READY" ? <LookupState lookup={lookup} /> : null}
      {results?.state === "WAITING" ? <Notice>{t("waiting")}</Notice> : null}
      {lookup.state === "READY" && results?.state === "FAILED" ? <Notice tone="warning">{problemWords(results.problem, t("failed"))}</Notice> : null}

      {results ? <ResultsFigures lookup={lookup} results={results} /> : null}

      <DataTable
        rows={paged.pageRows}
        rowKey={(row) => `${row.position}-${row.url}`}
        rowClassName={(row) => (row.who === "YOU" ? "bg-brand/5" : "")}
        onRowClick={(row) => router.push(resultHref(lookupId, row.position))}
        search={{ value: search, onChange: setSearch, placeholder: t("search") }}
        filters={
          <>
            {measured ? (
              <TickSelect
                label={t("who")}
                everyWord={t("everyWebsite")}
                choices={[{ key: "you", label: t("whoYou") }, { key: "rivals", label: t("whoRivals") }, { key: "others", label: t("whoOthers") }]}
                ticked={WHO_CHOICES.filter((key) => !whoLeftOut.includes(key))}
                onChange={(next) => setWhoLeftOut(WHO_CHOICES.filter((key) => !next.includes(key)))}
              />
            ) : null}
            {classes.length > 1 ? (
              <TickSelect
                label={t("classification")}
                everyWord={t("everyClassification")}
                choices={classes.map((key) => ({ key, label: className(key) }))}
                ticked={classes.filter((key) => !classesLeftOut.includes(key))}
                onChange={(next) => setClassesLeftOut(classes.filter((key) => !next.includes(key)))}
              />
            ) : null}
          </>
        }
        cardHeader={
          <TableBar
            footer={paged.footer}
            noun="pages"
            actions={
              <ListDownload
                fileName="google-results"
                rows={sorted}
                columns={[
                  { header: t("position"), value: (row) => row.position },
                  { header: t("page"), value: (row) => row.url },
                  { header: tk("result.titleOnGoogle"), value: (row) => row.title },
                  { header: t("classification"), value: (row) => className(classOf(row)) },
                  { header: t("pageRank"), value: (row) => pageRankOf(row.strength) },
                  { header: tk("result.refDomains"), value: (row) => row.linkingSites },
                  { header: tk("result.traffic"), value: (row) => row.visits },
                  { header: tk("result.keywords"), value: (row) => row.keywords },
                  { header: tk("result.topKeyword"), value: (row) => row.topKeyword },
                ]}
              />
            }
          />
        }
        empty={{ icon: <Search className="h-8 w-8 text-muted/30" />, label: rows.length > 0 ? t("noMatch") : t("empty") }}
        footer={{ ...paged.footer, note }}
        sort={tableSort}
        columns={[
          {
            key: "page",
            header: t("page"),
            className: `${CUT_COLUMN.first} min-w-[160px]`,
            cell: (row) => (
              <MarkedHost host={row.domain} owned={row.who === "YOU"} iconUrl={iconOf(row.domain)}>
                <PageLinkCell href={resultHref(lookupId, row.position)} page={readableAddress(row.url)} title={row.title} />
              </MarkedHost>
            ),
          },
          { key: "position", header: <span title={t("positionHover")}>{t("position")}</span>, align: "right", sortable: true, className: "w-[96px]", cell: (row) => <FigureCell value={row.position} /> },
          { key: "rank", header: <span title={t("pageRankHover")}>{t("pageRank")}</span>, align: "right", sortable: true, cell: (row) => <FigureCell value={pageRankOf(row.strength)} /> },
          { key: "domains", header: <span title={t("refDomainsHover")}>{t("refDomains")}</span>, align: "right", sortable: true, cell: (row) => <FigureCell value={row.linkingSites} /> },
          { key: "traffic", header: <span title={t("trafficHover")}>{t("traffic")}</span>, align: "right", sortable: true, cell: (row) => <FigureCell value={row.visits} text={formatVisits(row.visits)} /> },
          { key: "keywords", header: <span title={t("keywordsHover")}>{t("keywords")}</span>, align: "right", sortable: true, cell: (row) => <FigureCell value={row.keywords} /> },
        ]}
      />

      {results ? <WhereYouAre beyond={results.beyond} /> : null}
    </ResearchFrame>
  );
}

/** The four boxes: where the website was, its competitors in the top ten, the strongest page and the top ten's traffic. */
function ResultsFigures({ lookup, results }: { lookup: LookupOverview; results: Results }) {
  const t = useTranslations("keywordResearch.results");
  const tk = useTranslations("keywordResearch.keyword");
  const forWebsite = lookup.forWebsite;
  const position = forWebsite?.position ?? null;
  const positionDetail = !forWebsite
    ? tk("positionNoWebsite")
    : position !== null
      ? t("positionPage", { page: Math.ceil(position / 10) })
      : forWebsite.notInTop100
        ? tk("positionNotInTop100")
        : null;

  // Competitors as websites, not pages: one with two pages in the top ten counts once.
  const competitors = results.beyond.filter((row) => row.who === "RIVAL").length;
  const inTopTen = new Set(results.rows.filter((row) => row.who === "RIVAL").map((row) => row.domain)).size;
  const competitorsDetail = !forWebsite
    ? tk("positionNoWebsite")
    : competitors === 0
      ? t("competitorsNone")
      : inTopTen === competitors
        ? t("competitorsAll", { total: competitors })
        : t("competitorsSome", { count: inTopTen, total: competitors });

  const ranked = results.rows.filter((row) => row.strength !== null);
  const strongest = ranked.reduce<Row | null>((best, row) => (best === null || (row.strength ?? 0) > (best.strength ?? 0) ? row : best), null);
  const visited = results.rows.filter((row) => row.visits !== null);
  const traffic = visited.reduce((sum, row) => sum + (row.visits ?? 0), 0);

  return (
    <FigureRow>
      <Figure
        label={t("yourPosition")}
        value={position === null ? <NoFigure /> : formatNumber(position)}
        detail={positionDetail ? <OneLine>{positionDetail}</OneLine> : undefined}
      />
      <Figure
        label={t("competitorsShort")} about={t("competitors")}
        value={forWebsite && competitors > 0 ? formatNumber(inTopTen) : <NoFigure />}
        detail={<OneLine>{competitorsDetail}</OneLine>}
      />
      <Figure
        label={t("highestRankShort")} about={t("highestRank")}
        value={strongest ? formatNumber(pageRankOf(strongest.strength)) : <NoFigure />}
        detail={strongest ? <OneLine>{strongest.domain}</OneLine> : undefined}
      />
      <Figure
        label={t("topTraffic")}
        value={visited.length > 0 ? formatVisits(traffic) : <NoFigure />}
        detail={<OneLine>{t("topTrafficDetail")}</OneLine>}
      />
    </FigureRow>
  );
}
