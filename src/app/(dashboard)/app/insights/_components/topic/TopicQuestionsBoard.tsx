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
import { RecordLinkCell } from "@/src/app/(dashboard)/app/sites/_components/SiteCells";
import { useSitePager } from "@/src/app/(dashboard)/app/sites/_components/useSitePagedTable";
import { useSiteSearch } from "@/src/app/(dashboard)/app/sites/_components/useSiteParam";
import { HeadingHint, NAME_COLUMN, NARROW, fmt, mono } from "../TopicCells";
import { keywordHref, topicPartHref } from "../topicHrefs";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { useTopicHeader, type TopicReady } from "./TopicScreen";
import { GoogleNotIn, useGoogleChecked, useOf } from "./TopicBits";
import { CheckedOn } from "../map/TopicMapParts";
import { ABOUT_COST } from "./topicPageData";
import { openingKey } from "../openingKey";

type Question = NonNullable<FunctionReturnType<typeof api.topicSerpScreens.topicQuestions>>[number];

/** What a question is, as the Show filter and the boxes split them: about cost or not. */
type QuestionShow = "cost" | "other";
const QUESTION_SHOWS: QuestionShow[] = ["cost", "other"];

/**
 * Google's questions on the topic (the Topics canvas's `TopicQuestionsPage`): the People also ask questions Google
 * showed for the topic's keywords this month, those shown for the most keywords first.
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
  const { siteId, topicKey } = ready;
  const opening = useSearchParams().get("show");
  const [showing, setShowing] = useState<string[]>(QUESTION_SHOWS.includes(opening as QuestionShow) ? [opening as QuestionShow] : [...QUESTION_SHOWS]);
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const showOf = (row: Question): QuestionShow => (ABOUT_COST.test(row.question) ? "cost" : "other");
  const rows = questions.filter((row) => showing.includes(showOf(row)) && (!matches || matches(row.question)));
  const pager = useSitePager(rows);
  // Each box opens the table narrowed to the questions it counts (8 December 2026).
  const opens = (show?: QuestionShow) => `${topicPartHref(siteId, topicKey, "questions")}${show ? `?show=${show}` : ""}#questions`;
  const cost = questions.filter((row) => showOf(row) === "cost").length;
  const many = questions.filter((row) => row.times > 1).length;
  return (
    <>
      <FigureRow columns={3}>
        <Figure emphasis label={t("count")} value={fmt(questions.length)} href={opens()} />
        <Figure label={t("aboutCost")} value={of(cost, questions.length)} href={opens("cost")} />
        <Figure label={t("shownMore")} value={of(many, questions.length)} href={opens()} />
      </FigureRow>
      <div id="questions">
        <DataTable
          rows={pager.pageRows}
          rowKey={(row) => row.question}
          search={{ value: search, onChange: setSearch, placeholder: t("search") }}
          filters={<TickSelect align="end" changed={false} label={t("show")} everyWord={t("everyQuestion")} choices={QUESTION_SHOWS.map((key) => ({ key, label: t(`shows.${key}`) }))} ticked={showing} onChange={setShowing} />}
          cardHeader={<TableBar footer={pager.footer} noun="questions" title={t("tableTitle")} description={t("tableDescription")} />}
          empty={{ icon: <SearchIcon className="h-8 w-8 text-muted/30" />, label: questions.length > 0 ? t("none") : unchecked ? t("notChecked") : t("noneAtAll") }}
          footer={pager.footer}
          columns={[
            { key: "q", header: <HeadingHint words={t("question")} hover={t("questionHover")} />, className: NAME_COLUMN, cell: (row) => <span className="block truncate text-[13px] text-foreground" title={row.question}>{row.question}</span> },
            // The keyword it was shown under, so the count names one (8 December 2026: a "1" named no keyword).
            { key: "for", header: <HeadingHint words={t("shownFor")} hover={t("shownForHover")} />, className: "w-[24%] max-w-0", cell: (row) => (row.shownFor ? <RecordLinkCell cut href={keywordHref(siteId, topicKey, row.shownFor)}>{row.shownFor}</RecordLinkCell> : mono("–", true)) },
            { key: "times", header: <HeadingHint words={t("keywords")} hover={t("keywordsHover")} />, align: "right", className: NARROW, cell: (row) => mono(fmt(row.times), row.times === 0) },
          ]}
        />
      </div>
    </>
  );
}
