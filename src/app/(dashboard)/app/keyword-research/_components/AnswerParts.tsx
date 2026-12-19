"use client";

import { useTranslations } from "next-intl";
import { ChartCard } from "@/src/ui/components/screens/ChartCard";
import { CompactList } from "@/src/ui/components/screens/CompactList";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { ExternalUrlCell } from "../../sites/_components/SiteCells";
import { MarkedHost } from "../../sites/_components/SiteMark";
import { formatNumber } from "../../sites/_components/siteFormat";
import { pathOf } from "./researchWords";
import type { LookupAnswers } from "./useLookup";

/**
 * What the AI says' parts (board Ai1 of keyword-research-four-pages-plan-2026-12-03.md): the prompt the four AI platforms
 * were asked, the brands they name most and the fan-out queries Google's AI Overview ran, each with the website's page
 * that answers it or a missing topic. Stacked full width, one under the other, as every panel is.
 */

type Who = LookupAnswers["mostNamed"][number]["who"];

/** Whose a brand is, in words: "You", "Your competitor", or nothing for another business. */
export function useWhoWord(): (who: Who) => string {
  const t = useTranslations("keywordResearch.ai");
  return (who) => (who === "YOU" ? t("whoYou") : who === "RIVAL" ? t("whoRival") : "");
}

/** Names in a sentence: "A", "A and B", "A, B and C". Never a comma before the and. */
export function useJoined(): (names: readonly string[]) => string {
  const t = useTranslations("keywordResearch.ai");
  return (names) => (names.length < 2 ? names.join("") : t("joinAnd", { first: names.slice(0, -1).join(", "), last: names[names.length - 1] }));
}

/** The prompt asked of the four AI platforms, as a person would put it. */
export function PromptCard({ question }: { question: string }) {
  const t = useTranslations("keywordResearch.ai");
  return (
    <ChartCard title={t("prompt")} hint={t("promptHint")}>
      <p className="text-[18px] font-medium text-foreground">{t("quoted", { question })}</p>
    </ChartCard>
  );
}

/** Named most: each brand the answers name, whose it is and how many of the platforms name it. */
export function NamedMost({ answers }: { answers: LookupAnswers }) {
  const t = useTranslations("keywordResearch.ai");
  const whoWord = useWhoWord();
  const answered = answers.figures?.answered ?? 0;
  return (
    <ChartCard title={t("namedMost")} hint={t("namedMostHint", { count: answered })}>
      <CompactList
        rows={answers.mostNamed}
        rowKey={(row) => row.host}
        searchText={(row) => row.host}
        empty={t("noneNamed")}
        columns={[
          { key: "brand", header: t("brand"), className: "max-w-0", cell: (row) => <MarkedHost host={row.host} owned={row.who === "YOU"} /> },
          { key: "who", header: t("who"), className: "w-[200px]", cell: (row) => <span className="text-[13px] text-secondary">{whoWord(row.who)}</span> },
          {
            key: "count",
            header: t("namedBy"),
            className: "w-[120px]",
            cell: (row) => <span className="whitespace-nowrap font-mono text-[12px] tabular-nums text-foreground">{t("ofAnswered", { count: row.count, answered })}</span>,
          },
        ]}
      />
    </ChartCard>
  );
}

/** Fan-out queries: the searches Google's AI Overview ran, how often, and the website's page for each or a missing topic. */
export function FanOut({ answers }: { answers: LookupAnswers }) {
  const t = useTranslations("keywordResearch.ai");
  const missing = answers.host ? answers.searches.filter((search) => search.page === null).length : 0;
  // With no searches there is nothing to have a page for, so the hint says only what the list is.
  const counted = Boolean(answers.host) && answers.searches.length > 0;
  return (
    <ChartCard title={t("fanOut")} hint={counted ? t("fanOutHint", { count: missing }) : t("fanOutHintNoWebsite")}>
      <CompactList
        rows={answers.searches}
        rowKey={(row) => row.query}
        searchText={(row) => row.query}
        empty={t("noSearches")}
        columns={[
          { key: "query", header: t("query"), className: "max-w-0", cell: (row) => <span title={row.query} className="block truncate text-[13px] text-foreground">{row.query}</span> },
          { key: "times", header: t("timesSeen"), className: "w-[120px]", cell: (row) => <span className="font-mono text-[12px] tabular-nums text-foreground">{formatNumber(row.times)}</span> },
          {
            key: "page",
            header: t("yourPage"),
            className: "max-w-0 w-[35%]",
            cell: (row) => (row.page
              ? <ExternalUrlCell url={row.page} label={pathOf(row.page)} cut />
              : answers.host ? <StatusLabel tone="warning">{t("missingTopic")}</StatusLabel> : null),
          },
        ]}
      />
    </ChartCard>
  );
}
