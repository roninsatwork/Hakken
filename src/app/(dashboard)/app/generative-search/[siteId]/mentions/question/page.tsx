"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useLocale, useTranslations } from "next-intl";
import { MessageSquareQuote } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { MOST_QUESTION_ANSWERS } from "@/convex/utils/generativeSearchLimits";
import { generativeMentionsPath, generativeYourPagePath } from "@/convex/utils/generativeSearchPaths";
import { shareSeen } from "@/convex/utils/sees/eyeData/visibility";
import { shareSees } from "@/convex/utils/sees/aiAnswers";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { HakkenMarkdown } from "@/src/ui/components/chat/HakkenMarkdown";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { useEngineLabel } from "@/src/ui/components/seo/engineLabel";
import { RecordLinkCell } from "../../../../sites/_components/SiteCells";
import { SiteChartCard } from "../../../../sites/_components/SiteChartCard";
import { SITE_SERIES_COLOURS, SiteLineChart } from "../../../../sites/_components/SiteCharts";
import { SiteMarks } from "../../../../sites/_components/SiteMark";
import { SiteSees } from "../../../../sites/_components/SiteSees";
import { datedRow } from "../../../../sites/_components/datedRows";
import { formatNumericDay, toCsv } from "../../../../sites/_components/siteFormat";
import { useSite, useSiteId } from "../../../../sites/_components/useSite";
import { useSitePager } from "../../../../sites/_components/useSitePagedTable";
import { sharedSiteQuery, useSiteTicks } from "../../../../sites/_components/useSiteParam";

type Question = NonNullable<FunctionReturnType<typeof api.generativeSearch.generativeQuestion>>;
type Website = Question["websites"][number];
type Answer = Question["answers"][number];

/** Who an answer named: the Show menu's choices, in the order the table opens on, the answers naming only rivals first. */
const KINDS = ["rivalsOnly", "both", "youOnly", "none"] as const;
type Kind = (typeof KINDS)[number];
type Row = Answer & { key: string; kind: Kind };

const kindOf = (answer: Answer): Kind => (answer.you ? (answer.rivals.length > 0 ? "both" : "youOnly") : answer.rivals.length > 0 ? "rivalsOnly" : "none");
const keyOf = (row: Row) => row.key;

/** The rivals drawn when the chart opens: the three named most on this question. The rest are a tick away. */
const OPENING_RIVALS = 3;

/**
 * A question's own page in Generative Search (docs/plans/active/generative-search-question-plan-2026-11-25.md; drawn and
 * agreed as `docs/plans/assets/generative-search-question/Question.dc.html`, 25 November 2026: "this is great i think we
 * build this"). Opened from a question in Mentions. A chart of how often the assistants named you and your rivals at each
 * check, three boxes counting the answers, then every assistant's answer at every check, the answers naming only your
 * rivals first. Each opens in its row, word for word, with the other businesses it named; the top one starts open.
 */
export default function GenerativeQuestionPage() {
  const t = useTranslations("generativeSearch.question");
  const tm = useTranslations("generativeSearch.mentions");
  const locale = useLocale();
  const siteId = useSiteId();
  const site = useSite();
  const params = useSearchParams();
  const prompt = params.get("question") ?? "";
  const engineLabel = useEngineLabel();
  const data = useQuery(api.generativeSearch.generativeQuestion, prompt ? { siteId, prompt } : "skip");
  const back = { label: t("back"), href: `${generativeMentionsPath(siteId)}${sharedSiteQuery(params)}` };

  const dayWords = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString(locale === "en" ? "en-GB" : locale, { day: "numeric", month: "long", timeZone: "UTC" });
  const nameOf = (entry: Pick<Website, "host" | "name">) => entry.name ?? entry.host;

  // The rivals named on this question, the most named first, each keeping its colour on the chart. You keep orange.
  const websites = useMemo(() => new Map((data?.websites ?? []).map((entry) => [entry.websiteId, entry])), [data]);
  const you = data?.websites.find((entry) => entry.isYou);
  const rivals = useMemo(() => {
    const named = new Map<string, number>();
    for (const answer of data?.answers ?? []) for (const websiteId of answer.rivals) named.set(websiteId, (named.get(websiteId) ?? 0) + 1);
    return (data?.websites ?? [])
      .filter((entry) => !entry.isYou && named.has(entry.websiteId))
      .sort((left, right) => (named.get(right.websiteId) ?? 0) - (named.get(left.websiteId) ?? 0) || left.host.localeCompare(right.host))
      .map((entry, at) => ({ ...entry, colour: SITE_SERIES_COLOURS[1 + (at % (SITE_SERIES_COLOURS.length - 1))] }));
  }, [data]);
  const [rivalsTicked, setRivalsTicked] = useState<string[] | null>(null);
  const rivalsShown = rivalsTicked ?? rivals.slice(0, OPENING_RIVALS).map((entry) => entry.websiteId);
  const answering = (data?.engines ?? []).filter((engine) => !data?.waiting.includes(engine));
  const [enginesTicked, setEnginesTicked] = useState<string[] | null>(null);
  const enginesShown = enginesTicked ?? answering;
  const counted = (data?.answers ?? []).filter((answer) => enginesShown.includes(answer.engine));

  // The chart: at each check, how many of the assistants ticked named you and each rival ticked.
  const days = [...new Set((data?.answers ?? []).map((answer) => answer.day))].sort();
  const drawn = [...(you ? [{ ...you, colour: SITE_SERIES_COLOURS[0] }] : []), ...rivals.filter((entry) => rivalsShown.includes(entry.websiteId))];
  const chartRows = days.map((day) => {
    const that = counted.filter((answer) => answer.day === day);
    return datedRow({ day }, Object.fromEntries(drawn.map((entry) => [entry.websiteId, that.filter((answer) => (entry.isYou ? answer.you : answer.rivals.includes(entry.websiteId))).length])));
  });
  const waiting = (data?.waiting ?? []).map(engineLabel);
  const listed = waiting.length <= 1 ? waiting.join("") : `${waiting.slice(0, -1).join(", ")} ${tm("table.and")} ${waiting.at(-1)}`;

  // The boxes and the table: every answer from the assistants ticked, filtered by the Show menu.
  const [shownTicks, setShown] = useSiteTicks("show");
  const shown = shownTicks ?? [...KINDS];
  const all: Row[] = counted
    .map((answer) => ({ ...answer, key: answer.pullId, kind: kindOf(answer) }))
    .sort((left, right) => KINDS.indexOf(left.kind) - KINDS.indexOf(right.kind) || right.day.localeCompare(left.day));
  const rows = all.filter((row) => shown.includes(row.kind));
  const pager = useSitePager(data === undefined ? undefined : rows, { isLoading: data === undefined });
  const countOf = (kind: Kind) => all.filter((row) => row.kind === kind).length;

  // What the eye reads: this question's answers from each assistant, and every website's count, in the shape Share of
  // voice gives it, so it finds yours against the rival named most and the assistant where a rival beats you (Q4).
  const voice = data ? answering.map((engine) => {
    const answers = data.answers.filter((answer) => answer.engine === engine);
    return {
      engine,
      asked: answers.length,
      lastDay: answers[0]?.day ?? null,
      sites: data.websites.map((entry) => ({ host: entry.host, isYou: entry.isYou, named: answers.filter((answer) => (entry.isYou ? answer.you : answer.rivals.includes(entry.websiteId))).length })),
    };
  }) : undefined;
  const seen = voice ? shareSeen(voice, engineLabel) : undefined;

  if (!prompt || data === null) {
    return (
      <>
        <DetailHeader back={back} icon={<MessageSquareQuote className="h-6 w-6 text-brand" />} title={prompt || t("notFoundTitle")} />
        <HakkenEmptyState icon={MessageSquareQuote} title={t("notFoundTitle")} description={t("notFoundDescription")} />
      </>
    );
  }

  const firstDay = days[0];
  const newestDay = days.at(-1);
  return (
    <>
      <DetailHeader
        back={back}
        icon={<MessageSquareQuote className="h-6 w-6 text-brand" />}
        title={prompt}
        // The assistants that have answered it: one not asked yet is said under the chart.
        description={data && answering.length > 0 ? t("description", { count: answering.length }) : undefined}
        pills={firstDay && newestDay ? (
          <>
            <TagLabel>{t("checked", { count: days.length, day: dayWords(firstDay) })}</TagLabel>
            <StatusLabel tone="success">{t("lastChecked", { day: dayWords(newestDay) })}</StatusLabel>
          </>
        ) : undefined}
      />
      <SiteSees section="generativeSearch" screen="aiShare" eye="question" seen={voice && shareSees(voice)} data={seen} />
      {data?.cut ? <Notice tone="info">{t("cut", { most: MOST_QUESTION_ANSWERS })}</Notice> : null}

      <SiteChartCard
        dated={false}
        title={t("chart.title")}
        hint={[
          firstDay && newestDay ? t("chart.hint", { from: dayWords(firstDay), to: dayWords(newestDay) }) : null,
          waiting.length > 0 ? t("chart.waiting", { count: waiting.length, engines: listed }) : null,
        ].filter(Boolean).join(" ")}
        controls={
          <div className="flex flex-wrap items-center gap-2">
            <TickSelect label={tm("chart.rivals")} everyWord={tm("chart.everyRival")} changed={false} choices={rivals.map((entry) => ({ key: entry.websiteId, label: nameOf(entry) }))} ticked={rivalsShown} onChange={setRivalsTicked} />
            <TickSelect label={tm("chart.assistants")} everyWord={tm("chart.everyAssistant")} changed={false} choices={answering.map((engine) => ({ key: engine, label: engineLabel(engine) }))} ticked={enginesShown} onChange={setEnginesTicked} />
          </div>
        }
        exportName={`${site?.host ?? "site"}-question-mentions`}
        csv={() => toCsv(["day", ...drawn.map((entry) => entry.host)], chartRows.map((row) => [row.day, ...drawn.map((entry) => Number(row[entry.websiteId] ?? 0))]))}
        enoughData={data === undefined || enginesShown.length === 0 || chartRows.length > 0}
      >
        {enginesShown.length > 0 ? (
          <SiteLineChart sharedScale pointDots={false} data={chartRows} series={drawn.map((entry) => ({ key: entry.websiteId, name: entry.isYou ? tm("chart.you") : nameOf(entry), colour: entry.colour }))} />
        ) : (
          <p className="py-16 text-center text-[13px] text-secondary">{tm("chart.noAssistant")}</p>
        )}
      </SiteChartCard>

      <FigureRow columns={3}>
        <Figure emphasis label={t("boxes.rivalsOnly")} value={String(countOf("rivalsOnly"))} detail={t("boxes.outOf", { count: all.length })} />
        <Figure label={t("boxes.namedYou")} value={String(countOf("both") + countOf("youOnly"))} detail={t("boxes.namedYouDetail", { count: all.length, only: countOf("youOnly") })} />
        <Figure label={t("boxes.none")} value={String(countOf("none"))} detail={t("boxes.outOf", { count: all.length })} />
      </FigureRow>

      <DataTable
        // Drawn again once the answers are in, so the top one starts open.
        key={data === undefined ? "loading" : "ready"}
        rows={pager.pageRows}
        rowKey={keyOf}
        footer={pager.footer}
        filters={<TickSelect align="end" label={tm("table.show")} everyWord={t("table.every")} choices={KINDS.map((kind) => ({ key: kind, label: tm(`table.kinds.${kind}`) }))} ticked={shown} onChange={setShown} />}
        rowClassName={(row) => (row.kind === "rivalsOnly" ? "bg-brand/5" : "")}
        rowDetail={{
          label: (row) => t("table.open", { engine: engineLabel(row.engine), day: dayWords(row.day) }),
          content: (row) => <AnswerInRow siteId={siteId} prompt={prompt} row={row} names={{ you: you ? nameOf(you) : null, rivals: row.rivals.map((websiteId) => websites.get(websiteId as Id<"websites">)).flatMap((entry) => (entry ? [nameOf(entry)] : [])) }} />,
          openAtFirst: rows[0] ? [rows[0].key] : [],
        }}
        cardHeader={<TableBar footer={pager.footer} noun="answers" title={t("table.title")} description={t("table.description")} />}
        empty={{ icon: <MessageSquareQuote className="h-8 w-8 text-muted/30" />, label: all.length > 0 ? t("table.noMatch") : t("table.empty") }}
        columns={[
          // The day first, as dd/mm/yy (Anthony, 25 November 2026: "the date needs to the first column - dd/mm/yy format").
          { key: "day", header: t("table.columns.asked"), className: "w-px whitespace-nowrap", cell: (row) => <span className="block truncate font-mono text-[12px] text-foreground" title={dayWords(row.day)}>{formatNumericDay(row.day)}</span> },
          { key: "engine", header: t("table.columns.assistant"), className: "w-full max-w-0", cell: (row) => <span className="block truncate text-[13px] text-foreground">{engineLabel(row.engine)}</span> },
          {
            key: "kind",
            header: <span title={t("table.columns.namedHover")}>{t("table.columns.named")}</span>,
            className: "w-px whitespace-nowrap",
            cell: (row) => <StatusLabel tone={row.kind === "rivalsOnly" ? "danger" : row.you ? "success" : "neutral"}>{tm(`table.kinds.${row.kind}`)}</StatusLabel>,
          },
          {
            key: "rivals",
            header: <span title={tm("table.columns.rivalsHover")}>{tm("table.columns.rivals")}</span>,
            className: "w-px whitespace-nowrap",
            cell: (row) => (
              <SiteMarks
                sites={row.rivals.flatMap((websiteId) => {
                  const entry = websites.get(websiteId as Id<"websites">);
                  return entry ? [{ key: websiteId, host: entry.host, owned: false, iconUrl: entry.iconUrl }] : [];
                })}
                label={(entry) => websites.get(entry.key as Id<"websites">)?.name ?? entry.host}
              />
            ),
          },
        ]}
      />
    </>
  );
}

/** How an answer treated you, as a status: a warning in red, a recommendation in green. */
const STANCE_TONES = { RECOMMENDED: "success", NAMED: "info", WARNED_AGAINST: "danger", NOT_NAMED: "neutral" } as const;

/** One line of an open answer: a small heading, then what it says. */
function RowLine({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[12px] text-muted">{label}</span>
      <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-foreground">{children}</span>
    </div>
  );
}

/**
 * One answer, opened in its row: what it said about you, your pages it linked to, and where the assistant's app was
 * read, your pages it read without linking and the cards it showed; then the other businesses it named, and its words,
 * your name and your rivals' marked.
 */
function AnswerInRow({ siteId, prompt, row, names }: { siteId: Id<"companyWebsites">; prompt: string; row: Row; names: { you: string | null; rivals: string[] } }) {
  const t = useTranslations("generativeSearch.question.table");
  const engineLabel = useEngineLabel();
  const answer = useQuery(api.generativeSearch.generativeAnswer, { siteId, prompt, pullId: row.pullId });
  if (answer === undefined) return <div className="h-16 animate-pulse rounded-lg bg-sidebar/30" aria-busy="true" />;
  // Your pages it linked to open their own page on Your pages (generative-search-four-pages-plan-2026-11-25.md, F5).
  const pages = (list: readonly string[]) => list.map((page) => <RecordLinkCell key={page} href={generativeYourPagePath(siteId, page)} className="text-[12px] text-info">{page}</RecordLinkCell>);
  const app = answer?.app ?? null;
  return (
    <div className="flex flex-col gap-4 py-2">
      {answer ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <RowLine label={t("saidAboutYou", { engine: engineLabel(row.engine) })}>
            <StatusLabel tone={STANCE_TONES[answer.stance]}>{t(`stances.${answer.stance}`)}</StatusLabel>
          </RowLine>
          <RowLine label={t("linkedPages")}>{answer.linked.length > 0 ? pages(answer.linked) : <span className="text-secondary">{t("noneOfYours")}</span>}</RowLine>
          {app && row.engine === "chatgpt" ? (
            <RowLine label={t("readPages")}>{app.read.length > 0 ? pages(app.read) : <span className="text-secondary">{t("none")}</span>}</RowLine>
          ) : null}
          {app ? <RowLine label={t("cards")}>{app.cards.length > 0 ? app.cards.join(", ") : <span className="text-secondary">{t("noCards")}</span>}</RowLine> : null}
        </div>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <span className="text-[12px] text-muted">{t("whoElse", { engine: engineLabel(row.engine) })}</span>
        <span className="text-[13px] text-foreground">{answer && answer.others.length > 0 ? answer.others.join(", ") : t("noOne")}</span>
      </div>
      {!answer || answer.text === null ? (
        <p className="text-[13px] text-muted">{t("notKept")}</p>
      ) : (
        <div className="max-w-[75ch] text-[13px] text-secondary">
          <HakkenMarkdown content={answer.text} highlight={names.you ? [names.you] : []} highlightOthers={names.rivals} />
        </div>
      )}
    </div>
  );
}
