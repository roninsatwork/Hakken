"use client";

import type { FunctionReturnType } from "convex/server";
import { useTranslations } from "next-intl";
import type { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { AiEngine } from "@/convex/seoAiEngines";
import { generativeYourPagePath } from "@/convex/utils/generativeSearchPaths";
import { HakkenMarkdown } from "@/src/ui/components/chat/HakkenMarkdown";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { useEngineLabel } from "@/src/ui/components/seo/engineLabel";
import { PageLinkCell } from "../../sites/_components/SiteCells";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";

/** One answer as it opens: a question's page reads it by its question, a question you asked by its ask. */
export type OpenedAnswer = FunctionReturnType<typeof api.generativeSearch.generativeAnswer>;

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
 * your name and your rivals' marked. Shared by a question's page (generative-search-four-pages-plan-2026-11-25.md, F5)
 * and a question you asked (generative-search-ask-plan-2026-11-25.md, A2), so an answer opens the same on both.
 */
export function AnswerDetail({ siteId, engine, answer, names, pageHref }: {
  siteId: Id<"companyWebsites">;
  engine: AiEngine;
  /** Undefined while it loads; null when it can't be read. */
  answer: OpenedAnswer | undefined;
  names: { you: string | null; rivals: string[] };
  /**
   * Where one of your pages it linked to opens. Generative Search's own page on Your pages unless given: Insights →
   * Pages opens its own page for it, as a click on an Insights page stays inside Insights (AGENTS.md).
   */
  pageHref?: (page: string) => string;
}) {
  const t = useTranslations("generativeSearch.question.table");
  const engineLabel = useEngineLabel();
  if (answer === undefined) return <LoadingBlock className="h-16" />;
  // Your pages it linked to open their own page on Your pages (generative-search-four-pages-plan-2026-11-25.md, F5).
  const hrefOf = pageHref ?? ((page: string) => generativeYourPagePath(siteId, page));
  // Each by its address on one line, cut with "…", since 16 December 2026, as every screen names a page.
  const pages = (list: readonly string[]) => list.map((page) => <PageLinkCell key={page} href={hrefOf(page)} page={page} />);
  const app = answer?.app ?? null;
  return (
    <div className="flex flex-col gap-4 py-2">
      {answer ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <RowLine label={t("saidAboutYou", { engine: engineLabel(engine) })}>
            <StatusLabel tone={STANCE_TONES[answer.stance]}>{t(`stances.${answer.stance}`)}</StatusLabel>
          </RowLine>
          <RowLine label={t("linkedPages")}>{answer.linked.length > 0 ? pages(answer.linked) : <span className="text-secondary">{t("noneOfYours")}</span>}</RowLine>
          {app && engine === "chatgpt" ? (
            <RowLine label={t("readPages")}>{app.read.length > 0 ? pages(app.read) : <span className="text-secondary">{t("none")}</span>}</RowLine>
          ) : null}
          {app ? <RowLine label={t("cards")}>{app.cards.length > 0 ? app.cards.join(", ") : <span className="text-secondary">{t("noCards")}</span>}</RowLine> : null}
        </div>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <span className="text-[12px] text-muted">{t("whoElse", { engine: engineLabel(engine) })}</span>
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
