"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useLocale, useTranslations } from "next-intl";
import { MessageSquareQuote, Plus } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { generativeAskPath } from "@/convex/utils/generativeSearchPaths";
import { askedSeen } from "@/convex/utils/sees/eyeData/generativeSearch";
import { shareSees } from "@/convex/utils/sees/aiAnswers";
import { formatTime } from "@/src/lib/dates";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { useEngineLabel } from "@/src/ui/components/seo/engineLabel";
import { SiteMarks } from "../../../../sites/_components/SiteMark";
import { SiteSees } from "../../../../sites/_components/SiteSees";
import { useSiteId } from "../../../../sites/_components/useSite";
import { useSitePager } from "../../../../sites/_components/useSitePagedTable";
import { sharedSiteQuery } from "../../../../sites/_components/useSiteParam";
import { AnswerDetail } from "../../../_components/AnswerDetail";

type Asked = NonNullable<FunctionReturnType<typeof api.generativeAsk.askedQuestion>>;
type Answer = Asked["answers"][number];
type Website = Asked["websites"][number];

/** Who an answer named, as a question's page says it: the answers naming only your rivals stand out. */
type Kind = "rivalsOnly" | "both" | "youOnly" | "none";
const kindOf = (answer: Answer): Kind => (answer.you ? (answer.rivals.length > 0 ? "both" : "youOnly") : answer.rivals.length > 0 ? "rivalsOnly" : "none");
const keyOf = (row: Answer) => row.pullId;
/** A time as the board says it: "16:40". */
const CLOCK = { options: { hour: "2-digit", minute: "2-digit" } } as const;

/**
 * A question you asked (docs/plans/active/generative-search-ask-plan-2026-11-25.md, A2; drawn and agreed as
 * `docs/plans/assets/generative-search-ask/Asked.dc.html`). Opens straight after Ask. Each assistant's answer fills its
 * row as it comes back, read live, and opens in place as on a question's page; the rest say they're still answering.
 * Track this question puts it on the website's list, asked again at every check.
 */
export default function GenerativeAskedPage() {
  const t = useTranslations("generativeSearch.asked");
  const tq = useTranslations("generativeSearch.question");
  const tm = useTranslations("generativeSearch.mentions");
  const locale = useLocale();
  const siteId = useSiteId();
  const params = useSearchParams();
  const askId = params.get("ask") as Id<"generativeAsks"> | null;
  const engineLabel = useEngineLabel();
  const data = useQuery(api.generativeAsk.askedQuestion, askId ? { siteId, askId } : "skip");
  const setup = useQuery(api.generativeAsk.askSetup, { siteId });
  const track = useMutation(api.generativeAsk.trackAsked);
  const { run, isBusy } = useAdminAction({ scope: "generative-search-track" });
  const back = { label: t("back"), href: `${generativeAskPath(siteId)}${sharedSiteQuery(params)}` };

  const websites = useMemo(() => new Map((data?.websites ?? []).map((entry) => [entry.websiteId, entry])), [data]);
  const you = data?.websites.find((entry) => entry.isYou);
  const nameOf = (entry: Pick<Website, "host" | "name">) => entry.name ?? entry.host;
  const answered = (data?.answers ?? []).filter((answer) => answer.state === "ANSWERED");
  const waiting = (data?.answers ?? []).filter((answer) => answer.state === "WAITING").map((answer) => engineLabel(answer.engine));
  const listed = waiting.length <= 1 ? waiting.join("") : `${waiting.slice(0, -1).join(", ")} ${tm("table.and")} ${waiting.at(-1)}`;
  const countOf = (kind: Kind) => answered.filter((answer) => kindOf(answer) === kind).length;
  const pager = useSitePager(data === undefined ? undefined : data?.answers ?? [], { isLoading: data === undefined });

  // What the eye reads: these answers in the shape Share of voice gives it, as a question's page does.
  // A question asked's own eye (generative-search-four-pages-plan-2026-11-25.md, F7): the answers so far, who they named.
  const eyeData = data ? askedSeen(answered, data.websites, engineLabel, { rivalsOnly: tq("boxes.rivalsOnly"), namedYou: tq("boxes.namedYou") }) : undefined;
  const voice = data ? [...new Set(answered.map((answer) => answer.engine))].map((engine) => ({
    engine,
    asked: 1,
    lastDay: null,
    sites: data.websites.map((entry) => ({ host: entry.host, isYou: entry.isYou, named: answered.filter((answer) => answer.engine === engine && (entry.isYou ? answer.you : answer.rivals.includes(entry.websiteId))).length })),
  })) : undefined;

  if (!askId || data === null) {
    return (
      <>
        <DetailHeader back={back} icon={<MessageSquareQuote className="h-6 w-6 text-brand" />} title={t("notFoundTitle")} />
        <HakkenEmptyState icon={MessageSquareQuote} title={t("notFoundTitle")} description={t("notFoundDescription")} />
      </>
    );
  }

  const day = data ? new Date(data.askedAt).toLocaleDateString(locale === "en" ? "en-GB" : locale, { day: "numeric", month: "long", timeZone: "Europe/London" }) : "";
  const credits = (data?.answers.length ?? 0) * (setup?.perAnswer ?? 0);
  return (
    <>
      <DetailHeader
        back={back}
        icon={<MessageSquareQuote className="h-6 w-6 text-brand" />}
        title={data?.prompt ?? ""}
        description={data ? t("description", { count: data.answers.length }) : undefined}
        pills={data ? (
          <>
            <TagLabel>{t("askedAt", { day, time: formatTime(data.askedAt, CLOCK) })}</TagLabel>
            {waiting.length > 0 ? <StatusLabel tone="info" icon="working">{t("stillAnswering", { count: waiting.length, engines: listed })}</StatusLabel> : null}
            {data.tracked ? <StatusLabel tone="success">{t("tracked")}</StatusLabel> : null}
          </>
        ) : undefined}
        action={data && !data.tracked ? (
          <PagePrimaryAction icon={<Plus className="h-4 w-4" />} disabled={isBusy()} onClick={() => void run(() => track({ siteId, askId }), { fallbackMessage: t("trackFailed") })}>
            {t("track")}
          </PagePrimaryAction>
        ) : undefined}
      />
      {data && setup ? (
        <Notice>
          {data.tracked ? t("notice.tracked", { count: setup.tracked, limit: setup.limit }) : t("notice.track", { credits })}
        </Notice>
      ) : null}
      <SiteSees section="generativeSearch" screen="aiShare" eye="asked" seen={voice && shareSees(voice)} data={eyeData} />

      <FigureRow columns={3}>
        <Figure emphasis label={tq("boxes.rivalsOnly")} value={String(countOf("rivalsOnly"))} detail={t("boxes.soFar", { count: answered.length })} />
        <Figure label={tq("boxes.namedYou")} value={String(countOf("both") + countOf("youOnly"))} detail={t("boxes.namedYouSoFar", { count: answered.length, only: countOf("youOnly") })} />
        <Figure label={tq("boxes.none")} value={String(countOf("none"))} detail={t("boxes.soFar", { count: answered.length })} />
      </FigureRow>

      <DataTable
        // Drawn again once the answers are in, so the first answer starts open.
        key={answered.length > 0 ? "ready" : "waiting"}
        rows={pager.pageRows}
        rowKey={keyOf}
        footer={pager.footer}
        rowClassName={(row) => (row.state === "ANSWERED" && kindOf(row) === "rivalsOnly" ? "bg-brand/5" : "")}
        rowDetail={{
          label: (row) => t("table.open", { engine: engineLabel(row.engine) }),
          content: (row) => (row.state === "ANSWERED"
            ? <AskedAnswerInRow siteId={siteId} askId={askId} row={row} names={{ you: you ? nameOf(you) : null, rivals: row.rivals.flatMap((websiteId) => { const entry = websites.get(websiteId); return entry ? [nameOf(entry)] : []; }) }} />
            : null),
          openAtFirst: answered[0] ? [answered[0].pullId] : [],
        }}
        cardHeader={<TableBar footer={pager.footer} noun="answers" title={t("table.title")} description={t("table.description")} />}
        empty={{ icon: <MessageSquareQuote className="h-8 w-8 text-muted/30" />, label: t("table.empty") }}
        columns={[
          { key: "engine", header: tq("table.columns.assistant"), className: "w-full max-w-0", cell: (row) => <span className="block truncate text-[13px] text-foreground">{engineLabel(row.engine)}</span> },
          {
            key: "kind",
            header: <span title={tq("table.columns.namedHover")}>{tq("table.columns.named")}</span>,
            className: "w-px whitespace-nowrap",
            cell: (row) => {
              if (row.state === "WAITING") return <StatusLabel tone="info" icon="working">{t("table.stillAnswering")}</StatusLabel>;
              if (row.state === "FAILED") return <StatusLabel tone="neutral">{t("table.noAnswer")}</StatusLabel>;
              const kind = kindOf(row);
              return <StatusLabel tone={kind === "rivalsOnly" ? "danger" : row.you ? "success" : "neutral"}>{tm(`table.kinds.${kind}`)}</StatusLabel>;
            },
          },
          {
            key: "rivals",
            header: <span title={tm("table.columns.rivalsHover")}>{tm("table.columns.rivals")}</span>,
            className: "w-px whitespace-nowrap",
            cell: (row) => (row.rivals.length > 0 ? (
              <SiteMarks
                sites={row.rivals.flatMap((websiteId) => {
                  const entry = websites.get(websiteId);
                  return entry ? [{ key: websiteId, host: entry.host, owned: false, iconUrl: entry.iconUrl }] : [];
                })}
                label={(entry) => websites.get(entry.key as Id<"websites">)?.name ?? entry.host}
              />
            ) : <span className="text-[12px] text-muted">–</span>),
          },
          {
            key: "at",
            header: <span title={t("table.columns.answeredHover")}>{t("table.columns.answered")}</span>,
            align: "right",
            className: "w-px whitespace-nowrap",
            cell: (row) => <span className="font-mono text-[12px] text-foreground">{row.at === null ? "–" : formatTime(row.at, CLOCK)}</span>,
          },
        ]}
      />
    </>
  );
}

/** One answer to a question you asked, opened in its row: read by its ask, drawn as every opened answer is. */
function AskedAnswerInRow({ siteId, askId, row, names }: { siteId: Id<"companyWebsites">; askId: Id<"generativeAsks">; row: Answer; names: { you: string | null; rivals: string[] } }) {
  const answer = useQuery(api.generativeAsk.askedAnswer, { siteId, askId, pullId: row.pullId });
  return <AnswerDetail siteId={siteId} engine={row.engine} answer={answer} names={names} />;
}
