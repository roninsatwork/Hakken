"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { RefreshCw, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { answersSees } from "@/convex/utils/sees/research";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { useEngineLabel } from "@/src/ui/components/seo/engineLabel";
import { Button } from "@/src/ui/components/screens/Button";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { NoFigure } from "@/src/ui/components/screens/NoFigure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { CUT_COLUMN, RecordLinkCell } from "../../../sites/_components/SiteCells";
import { formatNumber } from "../../../sites/_components/siteFormat";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { useSiteSortedList, type SiteSortColumns } from "../../../sites/_components/useSiteSort";
import { FanOut, NamedMost, PromptCard, useJoined } from "../../_components/AnswerParts";
import { KeywordPills, headerDay, keywordBack } from "../../_components/KeywordPills";
import { ResearchFrame } from "../../_components/ResearchFrame";
import { LookupState } from "../../_components/LookupState";
import { OneLine, useProblemWords } from "../../_components/ResearchCells";
import { ResearchSees } from "../../_components/ResearchSees";
import { answerHref, useLookupAnswers, useLookupId, useLookupOverview, type LookupAnswers } from "../../_components/useLookup";

type Engine = LookupAnswers["engines"][number];

/** The AI platforms A to Z, as it opens; the most pages cited first. */
const SORTS: SiteSortColumns<Engine, "engine" | "citations"> = {
  engine: { value: (row) => row.engine, first: "asc" },
  citations: { value: (row) => row.cited.length, first: "desc" },
};
const engineOf = (row: Engine) => row.engine;

/**
 * What the AI says (board Ai1 of keyword-research-four-pages-plan-2026-12-03.md; Anthony, 3 December 2026: "just build
 * it"): in the keyword's header, with Ask again, the prompt the four AI platforms were asked, four boxes (how many name
 * the website, how many name a competitor, the brands named and the AI citations), a row for each platform opening its
 * answer word for word, then the brands named most and the fan-out queries Google's AI Overview ran. Opening the page
 * asks the first time (`openAnswers`); Ask again asks afresh.
 */
export default function LookupAnswersPage() {
  const t = useTranslations("keywordResearch.ai");
  const tk = useTranslations("keywordResearch");
  const tp = useTranslations("keywordResearch.page");
  const problemWords = useProblemWords();
  const engineLabel = useEngineLabel();
  const router = useRouter();
  const lookupId = useLookupId();
  const lookup = useLookupOverview();
  const answers = useLookupAnswers();
  const setup = useQuery(api.keywordResearch.researchSetup, {});
  const openAnswers = useMutation(api.keywordResearchAnswers.openAnswers);
  const { run, isBusy } = useAdminAction({ scope: "keyword-research-answers" });

  // Opened: asked the first time, and again once older than the company's days. A read-only account asks nothing.
  const opened = useRef<string | null>(null);
  const ready = lookup?.state === "READY" && lookup.canLookUp;
  useEffect(() => {
    if (!ready || opened.current === lookupId) return;
    opened.current = lookupId;
    void run(() => openAnswers({ lookupId }), { fallbackMessage: t("askFailed") });
  }, [ready, lookupId, openAnswers, run, t]);

  const { rows: sorted, tableSort } = useSiteSortedList(answers?.engines, SORTS, { opening: "engine", name: engineOf });
  const paged = useSitePager(sorted);
  if (!lookup) return null;

  const host = answers?.host ?? lookup.forWebsite?.host ?? null;
  const canAsk = answers?.canAsk === true && lookup.canLookUp;
  const askAgain = canAsk && setup ? (
    <Button
      variant="quiet"
      disabled={isBusy() || answers?.state === "WAITING"}
      onClick={() => void run(() => openAnswers({ lookupId, again: true }), { fallbackMessage: t("askFailed") })}
      className="inline-flex items-center gap-1.5"
    >
      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
      {t("askAgain", { credits: setup.creditsPerKeyword })}
    </Button>
  ) : undefined;
  const youLabel = (row: Engine) => (!row.answered
    ? <StatusLabel tone="neutral">{t("noAnswer")}</StatusLabel>
    : row.yourPlace !== null
      ? <StatusLabel tone="success">{t("namesYouAt", { place: row.yourPlace, count: row.named.length })}</StatusLabel>
      : <StatusLabel tone="neutral">{t("doesNotNameYou")}</StatusLabel>);

  return (
    <ResearchFrame
      current="past"
      header={
        <DetailHeader
          back={keywordBack(lookup)}
          icon={<Sparkles className="h-6 w-6 text-brand" />}
          title={t("title")}
          description={host ? t("description", { keyword: lookup.keyword }) : t("descriptionNoWebsite", { keyword: lookup.keyword })}
          pills={<><KeywordPills lookup={lookup} />{answers?.askedAt ? <TagLabel>{tp("askedOn", { day: headerDay(answers.askedAt) })}</TagLabel> : null}</>}
          action={answers?.state === "FAILED" ? undefined : askAgain}
        />
      }
    >
      <ResearchSees screen="ai" seen={answers ? answersSees(answers) : answers} />
      {answers?.sample ? <Notice>{tk("sample")}</Notice> : null}
      {lookup.state !== "READY" ? <LookupState lookup={lookup} /> : null}
      {answers?.state === "WAITING" ? (
        <Notice>{t("waiting")}</Notice>
      ) : answers?.state === "FAILED" ? (
        <Notice tone="warning" action={askAgain}>{problemWords(answers.problem, t("failed"))}</Notice>
      ) : answers && !answers.askedAt && lookup.state === "READY" && !lookup.canLookUp ? (
        <Notice>{t("notAskedReadOnly")}</Notice>
      ) : null}

      {answers?.question ? <PromptCard question={answers.question} /> : null}
      {answers?.figures ? <AnswerFigures answers={answers} figures={answers.figures} /> : null}

      {answers && answers.engines.length > 0 ? (
        <>
          <DataTable
            rows={paged.pageRows}
            rowKey={engineOf}
            onRowClick={(row) => router.push(answerHref(lookupId, row.engine))}
            cardHeader={<TableBar footer={paged.footer} noun="answers" />}
            empty={{ icon: <Sparkles className="h-8 w-8 text-muted/30" />, label: t("noAnswers") }}
            footer={{ ...paged.footer, note: setup && lookup.canLookUp ? tp("costNote", { credits: setup.creditsPerKeyword, days: setup.limits.reuseDays }) : undefined }}
            sort={tableSort}
            columns={[
              {
                key: "engine",
                header: t("platform"),
                sortable: true,
                className: `${CUT_COLUMN.first} min-w-[160px]`,
                cell: (row) => <RecordLinkCell href={answerHref(lookupId, row.engine)} cut>{engineLabel(row.engine)}</RecordLinkCell>,
              },
              { key: "you", header: <span title={host ? t("youHover", { host }) : undefined}>{t("you")}</span>, cell: youLabel },
              {
                key: "named",
                header: <span title={t("namedHover")}>{t("named")}</span>,
                className: CUT_COLUMN.second,
                cell: (row) => {
                  const named = row.named.map((entry) => entry.host).join(", ");
                  return named ? <span title={named} className="block truncate text-[13px] text-secondary">{named}</span> : <NoFigure />;
                },
              },
              {
                key: "citations",
                header: <span title={t("citationsHover")}>{t("citations")}</span>,
                align: "right",
                sortable: true,
                cell: (row) => <span className="font-mono text-[12px] tabular-nums text-foreground">{formatNumber(row.cited.length)}</span>,
              },
            ]}
          />
          <NamedMost answers={answers} />
          <FanOut answers={answers} />
        </>
      ) : null}
    </ResearchFrame>
  );
}

/** The four boxes: AI mentions, the platforms that name a competitor, the brands named and the AI citations. */
function AnswerFigures({ answers, figures }: { answers: LookupAnswers; figures: NonNullable<LookupAnswers["figures"]> }) {
  const t = useTranslations("keywordResearch.ai");
  const engineLabel = useEngineLabel();
  const joined = useJoined();
  const answered = answers.engines.filter((engine) => engine.answered);
  const first = answered.find((engine) => engine.yourPlace !== null);
  const namingRival = answered.filter((engine) => engine.rivalsNamed.length > 0).map((engine) => engineLabel(engine.engine));
  return (
    <FigureRow>
      <Figure
        label={t("aiMentions")}
        value={answers.host ? t("ofAnswered", { count: figures.nameYou, answered: figures.answered }) : <NoFigure />}
        detail={
          <OneLine>
            {!answers.host
              ? t("noWebsite")
              : first
                ? t("place", { engine: engineLabel(first.engine), place: first.yourPlace ?? 0, count: first.named.length })
                : t("noneNameYou")}
          </OneLine>
        }
      />
      <Figure
        label={t("nameARivalShort")} about={t("nameARival")}
        value={answers.host ? t("ofAnswered", { count: figures.nameARival, answered: figures.answered }) : <NoFigure />}
        detail={<OneLine>{!answers.host ? t("noWebsite") : namingRival.length > 0 ? joined(namingRival) : t("noRival")}</OneLine>}
      />
      <Figure
        label={t("brandsNamed")}
        value={formatNumber(figures.businessesNamed)}
        detail={<OneLine>{t("acrossAnswers", { count: figures.answered })}</OneLine>}
      />
      <Figure
        label={t("aiCitations")}
        value={formatNumber(figures.pagesCited)}
        detail={answers.host ? <OneLine>{figures.pagesCitedYours > 0 ? t("citedYours", { count: figures.pagesCitedYours }) : t("citedNoneYours")}</OneLine> : undefined}
      />
    </FigureRow>
  );
}
