"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useLocale, useTranslations } from "next-intl";
import { UserSearch } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { generativeBuyerQuestionPath } from "@/convex/utils/generativeSearchPaths";
import { buyerQuestionsSeen } from "@/convex/utils/sees/eyeData/generativeSearch";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { dayMonth } from "@/src/lib/creditWords";
import { AssistantLogos } from "@/src/ui/components/screens/AssistantLogos";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { useEngineLabel } from "@/src/ui/components/seo/engineLabel";
import { RecordLinkCell } from "../../../sites/_components/SiteCells";
import { SiteSees } from "../../../sites/_components/SiteSees";
import { useSiteId } from "../../../sites/_components/useSite";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { sharedSiteQuery, useSiteSearch, useSiteTicks } from "../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../sites/_components/useSiteSort";

type Buyer = FunctionReturnType<typeof api.generativeBuyer.buyerQuestions>["rows"][number];

const KINDS = ["SEARCH", "NAME", "GUIDE"] as const;
const NARROW = "w-px whitespace-nowrap";
const promptOf = (row: Buyer) => row.prompt;

/**
 * Buyer questions (docs/plans/active/generative-search-buyer-questions-plan-2026-12-04.md, B3; drawn and picked as
 * `docs/plans/assets/generative-search-buyer-questions/Way2.dc.html`, Anthony's "tis one"). The questions the website's
 * customers would ask an AI assistant, asked at every check as tracked questions are, outside the questions it can track.
 * Named you shows the logos of the assistants ticked that named you in their newest answers (his "make these logos to
 * save space"), and Not named those that answered without naming you (his "i want to see those that do and those that
 * dont"); a question opens its own page.
 */
export default function GenerativeBuyerQuestionsPage() {
  const t = useTranslations("generativeSearch.buyer");
  const tm = useTranslations("generativeSearch.mentions");
  const locale = useLocale();
  const params = useSearchParams();
  const siteId = useSiteId();
  const engineLabel = useEngineLabel();
  const data = useQuery(api.generativeBuyer.buyerQuestions, { siteId });
  const query = sharedSiteQuery(params);
  const opens = (prompt: string) => `${generativeBuyerQuestionPath(siteId, prompt)}${query.replace(/^\?/, "&")}`;

  // The Assistants menu: what Named you counts, from the assistants a check asks.
  const [enginesTicked, setEnginesTicked] = useState<string[] | null>(null);
  const enginesShown = useMemo(() => enginesTicked ?? data?.engines ?? [], [enginesTicked, data]);
  const ticked = useMemo(() => (row: Buyer) => row.namedBy.filter((engine) => enginesShown.includes(engine)), [enginesShown]);
  // The assistants ticked that answered without naming you: as important as those that did (Anthony, 4 December 2026:
  // "i want to see those that do and those that dont to create strategies for more coverage").
  const notNamed = useMemo(() => (row: Buyer) => row.answeredBy.filter((engine) => enginesShown.includes(engine) && !row.namedBy.includes(engine)), [enginesShown]);

  // The table: filtered by the Show menu and the search, the most searched first as it opens; every heading sorts.
  const [shownTicks, setShown] = useSiteTicks("show");
  const shown = useMemo<string[]>(() => shownTicks ?? [...KINDS], [shownTicks]);
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const rows = useMemo(() => data?.rows.filter((row) => shown.includes(row.kind) && (!matches || matches(row.prompt))), [data, shown, matches]);
  const sorts = useMemo<SiteSortColumns<Buyer, "question" | "volume" | "named" | "notNamed">>(() => ({
    question: { value: (row) => row.prompt, first: "asc" },
    volume: { value: (row) => row.volume, first: "desc" },
    named: { value: (row) => (row.answeredBy.length > 0 ? ticked(row).length : null), first: "desc" },
    notNamed: { value: (row) => (row.answeredBy.length > 0 ? notNamed(row).length : null), first: "desc" },
  }), [ticked, notNamed]);
  const { rows: sorted, tableSort } = useSiteSortedList(rows, sorts, { opening: "volume", name: promptOf });
  const pager = useSitePager(sorted, { isLoading: data === undefined });

  const all = data?.rows ?? [];
  const namedSome = all.filter((row) => ticked(row).length > 0).length;
  const kindWords = useMemo(() => Object.fromEntries(KINDS.map((kind) => [kind, t(`table.kinds.${kind}`)])), [t]);
  // The page's own eye (B5): how many an assistant named you on, by assistant and by kind, and the questions searched most.
  const eyeData = useMemo(() => (data ? buyerQuestionsSeen(data.rows, engineLabel, { named: t("boxes.named"), kinds: kindWords }) : undefined), [data, engineLabel, t, kindWords]);

  return (
    <div className="flex flex-col gap-9">
      <PageHeader icon={<UserSearch className="h-5 w-5 text-brand" />} title={t("title")} description={t("description")} />
      <SiteSees section="generativeSearch" screen="aiBuyer" eye="buyerQuestions" seen={null} data={eyeData} />
      <FigureRow columns={3}>
        <Figure
          label={t("boxes.questions")}
          value={data ? all.length.toLocaleString() : "–"}
          detail={data?.writtenAt ? t("boxes.questionsDetail", { day: dayMonth(data.writtenAt, locale) }) : undefined}
        />
        <Figure label={t("boxes.credits")} value={data ? (all.length * data.perCheck).toLocaleString() : "–"} detail={data ? t("boxes.creditsDetail", { each: data.perCheck }) : undefined} />
        <Figure label={t("boxes.namedShort")} about={t("boxes.named")} value={data ? namedSome.toLocaleString() : "–"} detail={data ? t("boxes.namedDetail", { count: all.length }) : undefined} />
      </FigureRow>
      {data ? <Notice>{t("notice", { limit: data.trackLimit })}</Notice> : null}

      <DataTable
        rows={pager.pageRows}
        rowKey={promptOf}
        search={{ value: search, onChange: setSearch, placeholder: tm("table.search") }}
        filters={(
          <>
            <TickSelect align="end" label={tm("chart.assistants")} everyWord={tm("chart.everyAssistant")} choices={(data?.engines ?? []).map((engine) => ({ key: engine, label: engineLabel(engine) }))} ticked={enginesShown} onChange={setEnginesTicked} />
            <TickSelect align="end" label={t("table.show")} everyWord={t("table.everyKind")} choices={KINDS.map((kind) => ({ key: kind, label: kindWords[kind] }))} ticked={shown} onChange={setShown} />
          </>
        )}
        cardHeader={<TableBar footer={pager.footer} noun="questions" title={t("table.title")} description={t("table.description")} />}
        empty={{ icon: <UserSearch className="h-8 w-8 text-muted/30" />, label: all.length > 0 ? tm("table.noMatch") : t("table.empty") }}
        footer={pager.footer}
        sort={tableSort}
        columns={[
          { key: "question", header: t("table.columns.question"), sortable: true, className: "w-full max-w-0 min-w-[160px]", cell: (row) => <RecordLinkCell cut href={opens(row.prompt)}>{row.prompt}</RecordLinkCell> },
          {
            key: "volume",
            header: <span title={t("table.columns.volumeHover")}>{t("table.columns.volume")}</span>,
            sortable: true,
            align: "right",
            className: NARROW,
            cell: (row) => <span className="font-mono text-[12px] text-foreground">{row.volume === null ? "–" : row.volume.toLocaleString()}</span>,
          },
          {
            key: "named",
            header: <span title={t("table.columns.namedHover")}>{t("table.columns.named")}</span>,
            sortable: true,
            className: NARROW,
            cell: (row) => <NamedCell answered={row.answeredBy.length > 0} named={ticked(row)} noOne={t("table.noOne")} />,
          },
          {
            key: "notNamed",
            header: <span title={t("table.columns.notNamedHover")}>{t("table.columns.notNamed")}</span>,
            sortable: true,
            className: NARROW,
            cell: (row) => <NamedCell answered={row.answeredBy.length > 0} named={notNamed(row)} noOne={t("table.noOne")} />,
          },
        ]}
      />
    </div>
  );
}

/** Assistants as logos on one line: "–" for a question no assistant has answered yet, "No one" where the list is empty. */
function NamedCell({ answered, named, noOne }: { answered: boolean; named: readonly string[]; noOne: string }) {
  if (named.length > 0) return <AssistantLogos engines={named} />;
  return <span className="text-[13px] text-muted">{answered ? noOne : "–"}</span>;
}
