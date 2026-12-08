"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Search as SearchIcon } from "lucide-react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { ChartReadoutTable } from "@/src/ui/components/charts/ChartReadoutTable";
import { SiteBarChart } from "@/src/ui/components/charts/SiteCharts";
import { CHART_SERIES_ORANGE } from "@/src/ui/components/charts/chartPalette";
import { RecordLinkCell } from "@/src/app/(dashboard)/app/sites/_components/SiteCells";
import { TopicChartCard } from "../TopicChartCard";
import { useSitePager } from "@/src/app/(dashboard)/app/sites/_components/useSitePagedTable";
import { useSiteSearch } from "@/src/app/(dashboard)/app/sites/_components/useSiteParam";
import { HeadingHint, NAME_COLUMN, NARROW, fmt, mono } from "../TopicCells";
import { keywordHref, subtopicHref, topicPartHref } from "../topicHrefs";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { useTopicHeader, type TopicReady } from "./TopicScreen";
import { GoogleNotIn, KEYLESS, useGoogleChecked, useOf } from "./TopicBits";
import { CheckedOn } from "../map/TopicMapParts";
import { ABOUT_COST, leftOut, shortName } from "./topicPageData";
import { openingKey } from "../openingKey";

type Question = NonNullable<FunctionReturnType<typeof api.topicSerpScreens.topicQuestions>>[number];

/** What a question is, as the Show filter and the boxes split them: to answer or left out, and about cost or not. */
type QuestionShow = "answer" | "leftOut" | "cost";
const QUESTION_SHOWS: QuestionShow[] = ["answer", "leftOut", "cost"];

/**
 * Google's questions on the topic (the Topics canvas's `TopicQuestionsPage`): the People also ask questions Google
 * showed for the topic's keywords this month, each as the build filed it into a subtopic.
 */
export function TopicQuestionsBoard({ ready }: { ready: TopicReady }) {
  const header = useTopicHeader("questions", ready);
  const questions = useQuery(api.topicSerpScreens.topicQuestions, { siteId: ready.siteId, topicKey: ready.topicKey });
  const checked = useGoogleChecked(ready);
  const params = useSearchParams();
  return (
    <>
      {/* The days Google's pages were saved, which every question here comes from (8 December 2026). */}
      <DetailHeader {...header} pills={checked?.days ? <CheckedOn span={checked.days} day={null} /> : header.pills} />
      <GoogleNotIn checked={checked} topic={ready.detail.topic.name} host={ready.own} />
      {questions !== undefined && <Board key={openingKey(params)} ready={ready} questions={questions ?? []} unchecked={checked?.checked === 0} />}
    </>
  );
}

/** `unchecked`: none of the topic's keywords has Google's results yet, so the empty table says so rather than "none". */
function Board({ ready, questions, unchecked }: { ready: TopicReady; questions: Question[]; unchecked: boolean }) {
  const t = useTranslations("insights.topics.topic.questions");
  const of = useOf();
  const { detail, siteId, topicKey } = ready;
  const subtopic = new Map(detail.subtopics.map((sub) => [sub.key, sub]));
  const counts = new Map<string, number>();
  for (const row of questions) counts.set(row.subtopicKey, (counts.get(row.subtopicKey) ?? 0) + 1);
  const subs = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([key]) => key);
  const nameOf = (key: string) => subtopic.get(key)?.name ?? key;
  const [ticked, setTicked] = useState<string[]>(subs);
  const opening = useSearchParams().get("show");
  const [showing, setShowing] = useState<string[]>(QUESTION_SHOWS.includes(opening as QuestionShow) ? [opening as QuestionShow] : [...QUESTION_SHOWS]);
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const isOut = (row: Question) => { const sub = subtopic.get(row.subtopicKey); return !!sub && leftOut(sub); };
  const showsOf = (row: Question): QuestionShow[] => [isOut(row) ? "leftOut" : "answer", ...(ABOUT_COST.test(row.question) ? ["cost" as const] : [])];
  const rows = questions.filter((row) => ticked.includes(row.subtopicKey) && showsOf(row).some((show) => showing.includes(show)) && (!matches || matches(row.question)));
  const pager = useSitePager(rows);
  // Each box opens the table narrowed to the questions it counts (8 December 2026).
  const opens = (show?: QuestionShow) => `${topicPartHref(siteId, topicKey, "questions")}${show ? `?show=${show}` : ""}#questions`;
  const inTopic = questions.filter((row) => !isOut(row)).length;
  const cost = questions.filter((row) => ABOUT_COST.test(row.question)).length;
  const bars = subs.map((key) => ({ label: shortName(nameOf(key)), name: nameOf(key), value: counts.get(key) ?? 0 }));
  return (
    <>
      <FigureRow columns={4}>
        <Figure emphasis label={t("count")} value={fmt(questions.length)} href={opens()} />
        <Figure label={t("inTopic")} value={of(inTopic, questions.length)} href={opens("answer")} />
        <Figure label={t("aboutCost")} value={of(cost, questions.length)} href={opens("cost")} />
        <Figure label={t("leftOut")} value={of(questions.length - inTopic, questions.length)} href={opens("leftOut")} />
      </FigureRow>
      <TopicChartCard title={t("chartTitle")} hint={t("chartHint")} exportName={`${ready.own}-${topicKey}-questions`} enoughData={questions.length > 0}>
        <div className={KEYLESS}>
          <SiteBarChart
            data={bars}
            named
            series={[{ key: "value", name: t("count"), colour: CHART_SERIES_ORANGE }]}
            labels={(value) => fmt(value)}
            readout={({ row }) => (
              <ChartReadoutTable heading={String(row.name)} columns={[{ key: "count", label: t("count") }]} rows={[{ key: "value", name: t("count"), colour: CHART_SERIES_ORANGE, cells: { count: { text: fmt(Number(row.value)) } } }]} />
            )}
          />
        </div>
      </TopicChartCard>
      <div id="questions">
        <DataTable
          rows={pager.pageRows}
          rowKey={(row) => `${row.subtopicKey}|${row.question}`}
          search={{ value: search, onChange: setSearch, placeholder: t("search") }}
          filters={
            <>
              <TickSelect align="end" changed={false} label={t("show")} everyWord={t("everyQuestion")} choices={QUESTION_SHOWS.map((key) => ({ key, label: t(`shows.${key}`) }))} ticked={showing} onChange={setShowing} />
              <TickSelect align="end" changed={false} label={t("subtopic")} everyWord={t("everySubtopic")} choices={subs.map((key) => ({ key, label: nameOf(key) }))} ticked={ticked} onChange={setTicked} />
            </>
          }
          cardHeader={<TableBar footer={pager.footer} noun="questions" title={t("tableTitle")} description={t("tableDescription")} />}
          empty={{ icon: <SearchIcon className="h-8 w-8 text-muted/30" />, label: questions.length > 0 ? t("none") : unchecked ? t("notChecked") : t("noneAtAll") }}
          footer={pager.footer}
          columns={[
            { key: "q", header: <HeadingHint words={t("question")} hover={t("questionHover")} />, className: NAME_COLUMN, cell: (row) => <span className="block truncate text-[13px] text-foreground" title={row.question}>{row.question}</span> },
            { key: "sub", header: <HeadingHint words={t("subtopic")} hover={t("subtopicHover")} />, className: NARROW, cell: (row) => <RecordLinkCell href={subtopicHref(siteId, topicKey, row.subtopicKey)}>{nameOf(row.subtopicKey)}</RecordLinkCell> },
            // The keyword it was shown under, so the count names one (8 December 2026: a "1" named no keyword).
            { key: "for", header: <HeadingHint words={t("shownFor")} hover={t("shownForHover")} />, className: "w-[24%] max-w-0", cell: (row) => (row.shownFor ? <RecordLinkCell cut href={keywordHref(siteId, topicKey, row.shownFor)}>{row.shownFor}</RecordLinkCell> : mono("–", true)) },
            { key: "times", header: <HeadingHint words={t("keywords")} hover={t("keywordsHover")} />, align: "right", className: NARROW, cell: (row) => mono(fmt(row.times), row.times === 0) },
          ]}
        />
      </div>
    </>
  );
}
