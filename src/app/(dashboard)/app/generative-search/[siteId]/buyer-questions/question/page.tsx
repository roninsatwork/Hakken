"use client";

import { useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useLocale, useTranslations } from "next-intl";
import { MessageSquareQuote } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { generativeAskPath, generativeBuyerQuestionsPath, generativeYourPagePath } from "@/convex/utils/generativeSearchPaths";
import { buyerQuestionSeen } from "@/convex/utils/sees/eyeData/generativeSearch";
import { dayMonth } from "@/src/lib/creditWords";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { AssistantLogos } from "@/src/ui/components/screens/AssistantLogos";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { FactsList } from "@/src/ui/components/screens/FactsList";
import { DetailHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { useEngineLabel } from "@/src/ui/components/seo/engineLabel";
import { ExternalUrlCell, PageLinkCell } from "../../../../sites/_components/SiteCells";
import { SiteMarks } from "../../../../sites/_components/SiteMark";
import { SiteSees } from "../../../../sites/_components/SiteSees";
import { useSiteId } from "../../../../sites/_components/useSite";
import { useSitePager } from "../../../../sites/_components/useSitePagedTable";
import { sharedSiteQuery } from "../../../../sites/_components/useSiteParam";
import { AnswerDetail } from "../../../_components/AnswerDetail";

type Question = NonNullable<FunctionReturnType<typeof api.generativeBuyer.buyerQuestion>>;
type Assistant = Question["byAssistant"][number];
type Website = Question["websites"][number];

/** A saved day, "2026-12-02", at midday in the UK, so it is said as the same day anywhere. */
const middayOf = (day: string) => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)), 12);
const mono = (value: string) => <span className="font-mono">{value}</span>;

/**
 * A buyer question's own page (docs/plans/active/generative-search-buyer-questions-plan-2026-12-04.md, B3; drawn and
 * picked as `docs/plans/assets/generative-search-buyer-questions/Question.dc.html`, Anthony's "this one"). Opens on top of
 * Buyer questions, as a record does. Its header says when it was written, when it was last asked and which assistants
 * named you (his "why are these not on the detail page"). One card says what it was written from, its search volume,
 * your position and page in Google for it and what asking it now costs; above the table (his "move the about this
 * question to above the table too"). The table lists every assistant a check asks: Yes or No for whether its newest
 * answer named you, the competitors it named and the day it was asked. Each answer opens in its row, word for word,
 * with every business it named, as a tracked question's answers do (Anthony, 4 December 2026: "how can we perform seo
 * if we dont know who they are naming"). Ask this question opens Ask AI assistants with it typed in.
 */
export default function GenerativeBuyerQuestionPage() {
  const t = useTranslations("generativeSearch.buyer.question");
  const tq = useTranslations("generativeSearch.question");
  const tm = useTranslations("generativeSearch.mentions");
  const locale = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const siteId = useSiteId();
  const engineLabel = useEngineLabel();
  const prompt = params.get("question") ?? "";
  const data = useQuery(api.generativeBuyer.buyerQuestion, prompt ? { siteId, prompt } : "skip");
  // Your pages AI assistants link to or read, as Your pages lists them: the page Google shows opens its own page there
  // when it's one of them (16 December 2026, as every screen names a page by its address and opens its detail).
  const yourPages = useQuery(api.generativePages.generativePages, data?.page ? { siteId } : "skip");
  const query = sharedSiteQuery(params);
  const pager = useSitePager(data === undefined ? undefined : data?.byAssistant ?? [], { isLoading: data === undefined });
  const back = { label: t("back"), href: `${generativeBuyerQuestionsPath(siteId)}${query}` };
  // The page's own eye (B5): the newest answers that named you, and the assistants that answered without naming you.
  const eyeData = useMemo(() => (data ? buyerQuestionSeen(data, engineLabel, { namedYou: t("namedYou"), notNamed: t("notNamed") }) : undefined), [data, engineLabel, t]);
  // You and your competitors, by the name the company knows each by: who an answer named.
  const websites = useMemo(() => new Map((data?.websites ?? []).map((entry) => [entry.websiteId, entry])), [data]);
  const nameOf = (entry: Pick<Website, "host" | "name">) => entry.name ?? entry.host;
  const you = data?.websites.find((entry) => entry.isYou);
  const rivalsOf = (row: Assistant) => row.rivals.flatMap((websiteId) => { const entry = websites.get(websiteId); return entry && !entry.isYou ? [entry] : []; });

  if (!prompt || data === null) {
    return (
      <>
        <DetailHeader back={back} icon={<MessageSquareQuote className="h-6 w-6 text-brand" />} title={prompt || t("back")} />
        <HakkenEmptyState icon={MessageSquareQuote} title={t("missing")} description={t("missingHelp")} />
      </>
    );
  }

  return (
    <>
      <DetailHeader
        back={back}
        icon={<MessageSquareQuote className="h-6 w-6 text-brand" />}
        title={prompt}
        description={t("description")}
        pills={data ? (
          <>
            <TagLabel>{t("written", { day: dayMonth(data.writtenAt, locale) })}</TagLabel>
            {data.askedDay ? <TagLabel>{t("asked", { day: dayMonth(middayOf(data.askedDay), locale) })}</TagLabel> : <StatusLabel tone="neutral">{t("notAsked")}</StatusLabel>}
            {data.askedDay ? (
              <span className="inline-flex items-center gap-2 text-[12px] text-secondary">
                {t("namedYou")}
                {data.namedBy.length > 0 ? <AssistantLogos engines={data.namedBy} /> : <span className="text-foreground">{t("noOne")}</span>}
              </span>
            ) : null}
          </>
        ) : undefined}
        action={(
          <PagePrimaryAction icon={<MessageSquareQuote className="h-4 w-4" />} onClick={() => router.push(`${generativeAskPath(siteId, prompt)}${query.replace(/^\?/, "&")}`)}>
            {t("ask")}
          </PagePrimaryAction>
        )}
      />
      <SiteSees section="generativeSearch" screen="aiBuyer" eye="buyerQuestion" seen={null} data={eyeData} />
      {data ? (
        <SettingsCard title={t("about")}>
          <FactsList
            facts={[
              { label: t("facts.from"), value: data.kind === "NAME" ? t("facts.yourName") : data.from },
              { label: t("facts.volume"), value: mono(data.volume === null ? "–" : data.volume.toLocaleString()) },
              { label: t("facts.position"), value: data.position === null ? "–" : t("facts.positionValue", { position: data.position }) },
              {
                label: t("facts.page"),
                value: !data.page ? "–"
                  : yourPages?.rows.some((row) => row.page === data.page?.path)
                    ? <PageLinkCell href={`${generativeYourPagePath(siteId, data.page.path)}${query.replace(/^\?/, "&")}`} page={data.page.path} />
                    : <ExternalUrlCell url={data.page.address} label={data.page.path} cut />,
              },
              { label: t("facts.credits"), value: mono(data.perQuestion.toLocaleString()) },
            ]}
          />
        </SettingsCard>
      ) : null}
      {/* Every assistant a check asks, named you or not (Anthony, 4 December 2026, on the built page: "i want to see those
          that do and those that dont to create strategies for more coverage"). */}
      <DataTable
        rows={pager.pageRows}
        rowKey={(row) => row.engine}
        rowDetail={{
          label: (row) => tq("table.open", { engine: engineLabel(row.engine), day: row.day ? dayMonth(middayOf(row.day), locale) : "" }),
          content: (row) => (row.pullId
            ? <BuyerAnswerInRow siteId={siteId} prompt={prompt} pullId={row.pullId} engine={row.engine} names={{ you: you ? nameOf(you) : null, rivals: rivalsOf(row).map(nameOf) }} />
            : null),
        }}
        cardHeader={<TableBar footer={pager.footer} noun="assistants" title={t("assistants.title")} description={t("assistants.description")} />}
        empty={{ icon: <MessageSquareQuote className="h-8 w-8 text-muted/30" />, label: t("notAsked") }}
        footer={pager.footer}
        columns={[
          {
            key: "assistant",
            header: t("assistants.columns.assistant"),
            className: "w-full max-w-0 min-w-[160px]",
            cell: (row) => (
              <span className="flex min-w-0 items-center gap-2 text-[13px] text-foreground">
                <AssistantLogos engines={[row.engine]} />
                <span className="truncate" title={engineLabel(row.engine)}>{engineLabel(row.engine)}</span>
              </span>
            ),
          },
          {
            key: "named",
            header: t("assistants.columns.named"),
            className: "w-px whitespace-nowrap",
            cell: (row) => (row.namedYou === null
              ? <StatusLabel tone="neutral">{t("notAsked")}</StatusLabel>
              : row.namedYou
                ? <StatusLabel tone="success">{t("assistants.yes")}</StatusLabel>
                : <StatusLabel tone="warning">{t("assistants.no")}</StatusLabel>),
          },
          {
            key: "rivals",
            header: <span title={tm("table.columns.rivalsHover")}>{tm("table.columns.rivals")}</span>,
            className: "w-px whitespace-nowrap",
            // Each competitor it named, its icon with its name on hover; "–" for none.
            cell: (row) => <SiteMarks sites={rivalsOf(row).map((entry) => ({ key: entry.websiteId, host: entry.host, owned: false, iconUrl: entry.iconUrl }))} label={(entry) => websites.get(entry.key as Id<"websites">)?.name ?? entry.host} />,
          },
          {
            key: "asked",
            header: t("assistants.columns.asked"),
            className: "w-px whitespace-nowrap",
            cell: (row) => <span className="text-[13px] text-foreground">{row.day ? dayMonth(middayOf(row.day), locale) : "–"}</span>,
          },
        ]}
      />
    </>
  );
}

/** One assistant's newest answer to a buyer question, opened in its row: drawn as every opened answer is (`AnswerDetail`). */
function BuyerAnswerInRow({ siteId, prompt, pullId, engine, names }: {
  siteId: Id<"companyWebsites">;
  prompt: string;
  pullId: Id<"seoDataPulls">;
  engine: Assistant["engine"];
  names: { you: string | null; rivals: string[] };
}) {
  const answer = useQuery(api.generativeBuyer.buyerAnswer, { siteId, prompt, pullId });
  return <AnswerDetail siteId={siteId} engine={engine} answer={answer} names={names} />;
}
