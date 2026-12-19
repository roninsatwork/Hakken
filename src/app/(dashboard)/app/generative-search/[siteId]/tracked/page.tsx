"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useTranslations } from "next-intl";
import { ListChecks, Pause, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { ukDay } from "@/convex/utils/calendarPeriods";
import { generativeQuestionPath } from "@/convex/utils/generativeSearchPaths";
import { trackedSeen } from "@/convex/utils/sees/eyeData/generativeSearch";
import { mentionsSees } from "@/convex/utils/sees/aiAnswers";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { formatDateTime } from "@/src/lib/dates";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { useCanWriteHere } from "@/src/ui/components/screens/AccessLevel";
import { ConfirmationModal } from "@/src/ui/components/screens/ConfirmationModal";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { PageHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { RowActions, RowIconButton } from "@/src/ui/components/screens/Table";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { useEngineLabel } from "@/src/ui/components/seo/engineLabel";
import { useTrackingPaths } from "../../../_components/trackingPaths";
import { RecordLinkCell } from "../../../sites/_components/SiteCells";
import { useSiteRange } from "../../../sites/_components/SiteDateRange";
import { SiteSees } from "../../../sites/_components/SiteSees";
import { formatNumericDay } from "../../../sites/_components/siteFormat";
import { useSiteId } from "../../../sites/_components/useSite";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { sharedSiteQuery, useSiteSearch } from "../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../sites/_components/useSiteSort";

type Tracked = FunctionReturnType<typeof api.generativeAsk.trackedQuestions>["rows"][number];

/** The table's order: the newest tracked first as it opens; any heading sorts the whole list, those asked before paused. */
const SORTS: SiteSortColumns<Tracked, "question" | "status" | "added"> = {
  question: { value: (row) => row.prompt, first: "asc" },
  status: { value: (row) => (row.isActive ? 0 : 1), first: "asc" },
  added: { value: (row) => row.addedAt, first: "desc" },
};
const promptOf = (row: Tracked) => row.prompt;

/**
 * Tracked questions (docs/plans/active/generative-search-ask-plan-2026-11-25.md, A3; drawn and agreed as
 * `docs/plans/assets/generative-search-ask/Tracked.dc.html`). Every question on the website's list, asked again at
 * every check: how many are tracked of the most the website can, what a check costs, and how many named you. A question
 * opens its own page; the bin stops tracking it, after a yes. Who each answer named, and which assistants are asked, are on
 * the question's page and in Mentions, so the table has no column for either (Anthony, 25 November 2026, on the board:
 * "we dont need this column", of each), which leaves the questions room to be read whole.
 *
 * Since 5 December 2026 the company adds its own questions here, changes their words and pauses them, where only a super
 * admin could in Admin (clients-make-their-own-changes-plan-2026-12-05.md; drawn as
 * `docs/plans/assets/clients-add-their-own/Tracked.dc.html`). A paused question isn't asked or charged, so a check's
 * credits count only those asked, but it still counts towards the most the website can track. People who can only read
 * see none of the buttons. The same page is copied inside the website's Settings (`trackingPaths.ts`), with no eye and no
 * question opening a page outside Settings.
 */
export default function GenerativeTrackedPage() {
  const t = useTranslations("generativeSearch.tracked");
  const tm = useTranslations("generativeSearch.mentions");
  const router = useRouter();
  const params = useSearchParams();
  const siteId = useSiteId();
  const range = useSiteRange();
  const engineLabel = useEngineLabel();
  const data = useQuery(api.generativeAsk.trackedQuestions, { siteId });
  const stop = useMutation(api.generativeAsk.stopTracking);
  const pause = useMutation(api.generativeAsk.pauseTrackedQuestion);
  const canChange = useCanWriteHere();
  const { run, isBusy } = useAdminAction({ scope: "generative-search-stop-tracking" });
  const [stopping, setStopping] = useState<Tracked | null>(null);
  const query = sharedSiteQuery(params);
  const paths = useTrackingPaths(siteId);
  // A question opens its own page in Generative Search; inside Settings it opens nothing, so nobody leaves Settings.
  const opens = (prompt: string) => (paths.inSettings ? null : `${generativeQuestionPath(siteId, prompt)}${query.replace(/^\?/, "&")}`);

  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const rows = data?.rows.filter((row) => !matches || matches(row.prompt));
  const { rows: sorted, tableSort } = useSiteSortedList(rows, SORTS, { opening: "added", name: promptOf });
  const pager = useSitePager(sorted, { isLoading: data === undefined });
  const all = data?.rows ?? [];
  const credits = all.filter((row) => row.isActive).length * (data?.perCheck ?? 0);
  const setPaused = (row: Tracked, paused: boolean) =>
    void run(() => pause({ siteId, prompt: row.prompt, paused }), { key: `pause:${row.prompt}`, fallbackMessage: t("table.pauseFailed") });
  const namedSome = all.filter((row) => row.namedYou > 0).length;

  // What the eye reads: the same figures Mentions gives it, as these are the questions Mentions counts.
  const te = useTranslations("sites.aiMentions.eye");
  // Settings draws no eye, so it reads neither.
  const eyeRows = useQuery(api.siteAi.listMentions, paths.inSettings ? "skip" : { siteId });
  const eyeSeries = useQuery(api.siteCharts.siteSeries, paths.inSettings ? "skip" : { siteId, from: range.from, to: range.to, step: range.step });
  // Tracked questions' own eye (generative-search-four-pages-plan-2026-11-25.md, F7): Mentions' figures, with the
  // questions tracked of the most and those no assistant names you on.
  const seen = useMemo(() => (eyeRows && data
    ? trackedSeen(eyeRows, eyeSeries?.[0], data.rows, data.limit, engineLabel, { never: te("never"), warned: te("warned"), before: te("before") })
    : undefined), [eyeRows, eyeSeries, data, engineLabel, te]);

  return (
    <div className="flex flex-col gap-9">
      <PageHeader
        icon={<ListChecks className="h-5 w-5 text-brand" />}
        title={t("title")}
        description={t("description")}
        action={<PagePrimaryAction icon={<Plus className="h-4 w-4" />} onClick={() => router.push(`${paths.addQuestion}${query}`)}>{t("add")}</PagePrimaryAction>}
      />
      {paths.inSettings ? null : <SiteSees section="generativeSearch" screen="aiMentions" eye="tracked" seen={eyeRows && mentionsSees(eyeRows)} data={seen} />}
      <FigureRow columns={3}>
        <Figure label={t("boxes.tracked")} value={data ? String(all.length) : "–"} detail={data ? t("boxes.trackedDetail", { limit: data.limit }) : undefined} />
        <Figure label={t("boxes.credits")} value={data ? credits.toLocaleString() : "–"} detail={data ? t("boxes.creditsDetail", { each: data.perCheck }) : undefined} />
        <Figure label={t("boxes.namedShort")} about={t("boxes.named")} value={data ? String(namedSome) : "–"} detail={data ? t("boxes.namedDetail", { count: all.length }) : undefined} />
      </FigureRow>

      <DataTable
        rows={pager.pageRows}
        rowKey={promptOf}
        search={{ value: search, onChange: setSearch, placeholder: tm("table.search") }}
        cardHeader={<TableBar footer={pager.footer} noun="questions" title={t("table.title")} {...(paths.inSettings ? {} : { description: t("table.description") })} />}
        empty={{ icon: <ListChecks className="h-8 w-8 text-muted/30" />, label: all.length > 0 ? tm("table.noMatch") : t("table.empty") }}
        footer={pager.footer}
        sort={tableSort}
        columns={[
          { key: "question", header: t("table.columns.question"), sortable: true, className: "w-full max-w-0 min-w-[160px]", cell: (row) => {
            const href = opens(row.prompt);
            return href ? <RecordLinkCell cut href={href}>{row.prompt}</RecordLinkCell> : <span className="block truncate text-[13px] text-foreground" title={row.prompt}>{row.prompt}</span>;
          } },
          {
            key: "status",
            header: t("table.columns.status"),
            sortable: true,
            className: "w-px whitespace-nowrap",
            cell: (row) => (row.isActive ? <StatusLabel tone="success">{t("table.status.asked")}</StatusLabel> : <StatusLabel tone="neutral">{t("table.status.paused")}</StatusLabel>),
          },
          {
            key: "added",
            header: <span title={t("table.columns.addedHover")}>{t("table.columns.added")}</span>,
            sortable: true,
            className: "w-px whitespace-nowrap",
            cell: (row) => <span className="block truncate font-mono text-[12px] text-foreground" title={formatDateTime(row.addedAt)}>{formatNumericDay(ukDay(row.addedAt))}</span>,
          },
          // Change, pause or play, and stop tracking: none of them for someone who can only read.
          ...(canChange ? [{
            key: "actions",
            hiddenHeader: t("table.columns.actions"),
            align: "right" as const,
            cell: (row: Tracked) => (
              <RowActions alwaysVisible>
                <RowIconButton label={t("table.change", { question: row.prompt })} navigates onClick={() => router.push(`${paths.changeQuestion(row.prompt)}${query.replace(/^\?/, "&")}`)}>
                  <Pencil className="h-4 w-4" />
                </RowIconButton>
                {row.isActive ? (
                  <RowIconButton label={t("table.pause", { question: row.prompt })} onClick={() => setPaused(row, true)}>
                    <Pause className="h-4 w-4" />
                  </RowIconButton>
                ) : (
                  <RowIconButton label={t("table.play", { question: row.prompt })} onClick={() => setPaused(row, false)}>
                    <Play className="h-4 w-4" />
                  </RowIconButton>
                )}
                <RowIconButton label={t("table.stop", { question: row.prompt })} onClick={() => setStopping(row)}>
                  <Trash2 className="h-4 w-4" />
                </RowIconButton>
              </RowActions>
            ),
          }] : []),
        ]}
      />

      <ConfirmationModal
        isOpen={stopping !== null}
        onClose={() => setStopping(null)}
        title={t("confirm.title")}
        cancelLabel={t("confirm.keep")}
        confirmLabel={t("confirm.stop")}
        isSubmitting={isBusy("stop")}
        onConfirm={async () => {
          if (!stopping) return;
          const outcome = await run(() => stop({ siteId, prompt: stopping.prompt }), { key: "stop", fallbackMessage: t("confirm.failed") });
          if (outcome.ok) setStopping(null);
        }}
      >
        <p>{t("confirm.body", { question: stopping?.prompt ?? "" })}</p>
      </ConfirmationModal>
    </div>
  );
}
