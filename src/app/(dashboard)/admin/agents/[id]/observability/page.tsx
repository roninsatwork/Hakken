"use client";

import { DatedChart } from "@/src/ui/components/charts/DatedChart";
import { ColumnUpdates } from "@/src/ui/components/charts/GoogleUpdateMarkers";
import { countLine, daysHere, together } from "@/src/ui/components/charts/ChartUpdates";
import { useElementWidth } from "@/src/hooks/useElementWidth";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { useMemo, useState } from "react";
import { useQuery, usePaginatedQuery } from "convex/react";
import { formatCurrencyUsd } from "@/src/lib/currency";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { useParams, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Activity, AlertTriangle, ArrowRight, Loader2 } from "lucide-react";
import {
  describeRunStatus,
  describeToolName,
  describeTrigger,
  formatCount,
  formatCountChange,
  formatDayLabel,
  formatDuration,
  formatMoney,
  formatPercent,
  formatRateChange,
  formatRelativeTime,
  type Change,
  type LabelRef,
} from "@/src/app/(dashboard)/admin/agents/_lib/observabilityFormat";
import { Button } from "@/src/ui/components/screens/Button";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { toneForStatus } from "@/src/ui/components/screens/statusTone";
import { CompactList } from "@/src/ui/components/screens/CompactList";
import { MENU_PANEL } from "@/src/ui/components/screens/ControlFace";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import { Select } from "@/src/ui/components/screens/Select";
import { useNow } from "@/src/hooks/useNow";
import { FAILED_HATCH } from "../../_lib/observabilityStyles";

/** How many jobs the "latest" list shows before sending the reader to Activity. */
const LATEST_JOB_COUNT = 6;

/** Tall enough to read a shape off, short enough to leave the page scannable. */
const PLOT_HEIGHT = 150;

/** Below this there is no twentieth job, so there is no "1 in 20" to report. */
const SLOW_TAIL_MIN_JOBS = 20;

/** Four gridlines, so the scale reads top, two thirds, one third, nothing. */
const AXIS_FRACTIONS = [1, 2 / 3, 1 / 3, 0];

/**
 * Whole-number ticks, with duplicates removed.
 *
 * Jobs are counted, not measured, so a scale reading 1.33 is meaningless — and
 * on an agent with a single job the fractions all rounded to the same value and
 * the axis printed "1, 1, 0, 0".
 */
function buildAxisTicks(tallest: number): number[] {
  const ticks = AXIS_FRACTIONS.map((fraction) => Math.round(tallest * fraction));
  return ticks.filter((tick, index) => index === 0 || tick !== ticks[index - 1]);
}

const RANGES = [
  { labelKey: "ranges.day", days: 1 },
  { labelKey: "ranges.week", days: 7 },
  { labelKey: "ranges.month", days: 30 },
] as const;

type Analytics = NonNullable<ReturnType<typeof useAnalytics>>;

function useAnalytics(agentId: Id<"agents">, lookbackDays: number) {
  return useQuery(api.agentRuns.getAnalyticsForAgent, { agentId, lookbackDays });
}

/**
 * How this agent's Decisions went over the window (decisions-typesafe-plan.md,
 * Phase E). Shows nothing for an agent that makes none, rather than an empty
 * panel every other agent has to scroll past.
 */
function DecisionsPanel({ agentId, lookbackDays }: { agentId: Id<"agents">; lookbackDays: number }) {
  const t = useTranslations("admin.agents.details.observability.dashboard.decisions");
  const summary = useQuery(api.decisions.summaryForAgent, { agentId, lookbackDays });
  if (!summary || summary.ran === 0) return null;

  return (
    <section
      aria-label={t("aria")}
      className="border border-line px-5 py-4 flex flex-col gap-1"
    >
      <h3 className="text-[14px] font-semibold text-foreground tracking-tight">{t("title")}</h3>
      <p className="text-[12.5px] text-foreground">{t("line", { ran: summary.ran })}</p>
      <p className="text-[12px] text-secondary">
        {t("detail", { acted: summary.acted, handed: summary.handed, onRules: summary.onRules, cost: formatCurrencyUsd(summary.costUsd) })}
      </p>
      {summary.isPartial && <p className="text-[11px] text-muted">{t("partial", { runs: 50 })}</p>}
    </section>
  );
}


export default function AgentObservabilityPage() {
  const t = useTranslations("admin.agents.details.observability.dashboard");
  const params = useParams();
  const router = useRouter();
  const agentId = params.id as Id<"agents">;

  const [lookbackDays, setLookbackDays] = useState<number>(7);

  const analytics = useAnalytics(agentId, lookbackDays);
  const tools = useQuery(api.aiTools.getTools, {}) as Doc<"aiTools">[] | undefined;

  // Asks for exactly what it shows. It used to fetch a full admin page and
  // throw most of it away in the browser.
  const {
    results: runs,
    status: runsStatus,
    loadMore: loadMoreRuns,
  } = usePaginatedQuery(
    api.agentRuns.getForAgent,
    { agentId },
    { initialNumItems: LATEST_JOB_COUNT }
  );

  const toolNameByHandler = useMemo(() => {
    const map = new Map<string, string>();
    for (const tool of tools ?? []) map.set(tool.handlerMapping, tool.name);
    return map;
  }, [tools]);

  // Ticks rather than being read during render, so "10 minutes ago" stays true
  // on a screen somebody leaves open.
  const now = useNow();

  if (analytics === undefined) {
    return (
      <div className="w-full py-24 flex items-center justify-center text-muted">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  const hasHistory = analytics.totals.runs > 0;
  // The chart only shows with more than one day of activity, so the parts after it count on from wherever it left off.
  const showsChart = analytics.dailySeries.filter((day) => day.total > 0).length > 1;
  const firstAfterChart = showsChart ? 2 : 1;

  return (
    <div className="flex flex-col gap-6 w-full pb-12 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <PageHeader icon={null} title={t("title")} description={t("description")} />

        {/* A drop-down, never a row of buttons that switches the view (AGENTS.md, "No view switches"). */}
        <Select
          value={lookbackDays}
          onChange={(next) => setLookbackDays(Number(next))}
          className="self-start"
          chip={{ label: t("rangeLabel"), choice: t(RANGES.find((range) => range.days === lookbackDays)?.labelKey ?? "ranges.week"), changed: false }}
        >
          {RANGES.map((range) => (
            <option key={range.days} value={range.days}>{t(range.labelKey)}</option>
          ))}
        </Select>
      </div>

      <DecisionsPanel agentId={agentId} lookbackDays={lookbackDays} />

      {!hasHistory ? (
        <EmptyHistory />
      ) : (
        <>
          <Vitals analytics={analytics} days={lookbackDays} />
          {/* A week-long chart needs more than one day of activity to say
              anything. Below that it is a single bar in an empty grid. */}
          {showsChart && (
            <ActivityChart analytics={analytics} number={1} />
          )}

          {/* Full width and stacked rather than side by side. The design draws
              them as two columns, but inside the dashboard's own width that
              left both panels cramped — and on an agent with nothing wrong
              they were two mostly-empty boxes sharing a line. */}
          <FailureGroups
            number={firstAfterChart}
            analytics={analytics}
            now={now}
            onOpenRun={(runId) => router.push(`/admin/agents/${agentId}/observability/${runId}`)}
          />
          <ToolReliability number={firstAfterChart + 1} analytics={analytics} toolNameByHandler={toolNameByHandler} />

          <LatestJobs
            number={firstAfterChart + 2}
            runs={runs}
            isLoading={runsStatus === "LoadingFirstPage"}
            canLoadMore={runsStatus === "CanLoadMore"}
            onLoadMore={() => loadMoreRuns(LATEST_JOB_COUNT)}
            now={now}
            onOpenRun={(runId) => router.push(`/admin/agents/${agentId}/observability/${runId}`)}
            onSeeAll={() => router.push(`/admin/agents/${agentId}/runs`)}
          />

          {analytics.sampleTruncated && (
            <p className="text-[12px] text-muted">
              {t("truncated")}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function EmptyHistory() {
  const t = useTranslations("admin.agents.details.observability.dashboard");
  return <HakkenEmptyState icon={Activity} title={t("emptyTitle")} description={t("emptyBody")} />;
}

function Vitals({ analytics, days }: { analytics: Analytics; days: number }) {
  const t = useTranslations("admin.agents.details.observability.dashboard.vitals");
  const { current, previous } = analytics.comparison;
  const waiting = analytics.statusCounts.PENDING_APPROVAL ?? 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 border-l border-t border-line">
      <Vital
        label={t("jobsRun")}
        value={formatCount(current.runs)}
        change={formatCountChange(current.runs, previous.runs)}
        changeSuffix={t("thanBefore", { days })}
      />
      <Vital
        label={t("finishedCleanly")}
        value={formatPercent(current.successRate)}
        change={
          previous.runs === 0
            ? { label: { key: "change.nothingToCompare" }, direction: "unknown" }
            : formatRateChange(current.successRate, previous.successRate)
        }
        changeSuffix={t("thanBefore", { days })}
      />
      <Vital
        label={t("usuallyTakes")}
        value={
          analytics.latency.sampleSize === 0
            ? "—"
            : analytics.latency.medianMs === 0
              ? t("underASecond")
              : formatDuration(analytics.latency.medianMs)
        }
        footnote={
          analytics.latency.sampleSize === 0
            ? t("noFinishedJobs")
            // "1 in 20" needs at least twenty jobs to mean anything. Below that
            // the slowest of a handful was being reported as a rate, which is
            // the same invented precision this screen exists to remove.
            : analytics.latency.sampleSize < SLOW_TAIL_MIN_JOBS
              ? t("acrossJobs", { formatted: formatCount(analytics.latency.sampleSize), count: analytics.latency.sampleSize })
              : analytics.latency.p95Ms > analytics.latency.medianMs
                ? t("slowTail", { duration: formatDuration(analytics.latency.p95Ms) })
                : t("sameTime")
        }
      />
      <Vital
        label={t("costsPerJob")}
        value={formatMoney(current.costPerRunUsd)}
        footnote={t("overPeriod", { amount: formatMoney(current.costUsd) })}
      />
      <Vital
        label={t("waiting")}
        value={formatCount(waiting)}
        footnote={
          waiting > 0
            ? t("cannotFinish")
            : t("nothingHeld")
        }
      />
    </div>
  );
}

function Vital({
  label,
  value,
  change,
  changeSuffix,
  footnote,
}: {
  label: string;
  value: string;
  change?: Change;
  changeSuffix?: string;
  footnote?: string;
}) {
  // Change labels arrive as catalogue keys from the pure formatters.
  const tLabels = useTranslations("admin.agents.labels");
  return (
    // A figure in a row split by thin lines, as `FigureRow` draws, but five across (the kit's row stops at four).
    <div className="flex flex-col gap-2 border-b border-r border-line px-5 pt-[18px] pb-4 min-w-0">
      <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-secondary truncate">{label}</div>
      <div className="font-mono text-[26px] font-medium text-foreground tracking-tight tabular-nums leading-none">
        {value}
      </div>
      {change ? (
        <div className="text-[11.5px] text-muted flex items-center gap-1.5 flex-wrap">
          <span
            className={
              change.direction === "up"
                ? "text-success font-medium"
                : change.direction === "down"
                  ? "text-destructive font-medium"
                  : "text-muted font-medium"
            }
          >
            {tLabels(change.label.key, change.label.params)}
          </span>
          {change.direction !== "unknown" && changeSuffix ? <span>{changeSuffix}</span> : null}
        </div>
      ) : (
        <div className="text-[11.5px] text-muted">{footnote}</div>
      )}
    </div>
  );
}

function ActivityChart({ analytics, number }: { analytics: Analytics; number: number }) {
  const t = useTranslations("admin.agents.details.observability.dashboard.chart");
  const locale = useLocale();
  const series = analytics.dailySeries;
  const tallest = Math.max(1, ...series.map((day) => day.total));
  const tu = useTranslations("sites.googleUpdates.nouns");
  const tg = useTranslations("sites.googleUpdates");
  const [measure, width] = useElementWidth();
  // Each bar's day, in the days the runs are counted in, for Google's updates.
  const days = useMemo(() => series.map((day) => ({ day: new Date(day.dayStartMs).toISOString().slice(0, 10), succeeded: day.succeeded, failed: day.failed })), [series]);

  // Marked on the day the new configuration first carried traffic, so a reader
  // can see whether the shape of the chart changed when the agent did.
  const changedDays = useMemo(
    () => new Set(analytics.versionChangeDays),
    [analytics.versionChangeDays]
  );

  // Which of those markers gets to carry the wording.
  //
  // Every changed day used to render the full "Settings changed" pill. Change
  // the agent on four days in a row — which is an ordinary week of tuning —
  // and the four pills overlap and clip each other, so the chart reads
  // "Settir Settir Settir Settir Settings changed". Garbled text says less
  // than no text.
  //
  // The line still marks every changed day; only the wording thins out. The
  // spacing comes from how many days are on screen, because the same pill is
  // roughly one bar wide over seven days and roughly four bars wide over
  // thirty.
  const labelledChangeDays = useMemo(() => {
    const minimumGap = Math.max(1, Math.round(series.length / 7));
    const labelled = new Set<number>();
    let lastLabelled = -Infinity;

    series.forEach((day, index) => {
      if (!changedDays.has(day.dayStartMs)) return;
      if (index - lastLabelled < minimumGap) return;
      labelled.add(day.dayStartMs);
      lastLabelled = index;
    });

    return labelled;
  }, [series, changedDays]);

  return (
    <section className="flex flex-col gap-4">
      <SectionBar number={number} title={t("title")} description={t("hint")} />

      {/* Columns span the card so the week reads left to right, but each bar is
          capped inside its column: stretched to full width a seven-day series
          reads as slabs and the shape of the week disappears. */}
      <DatedChart
        name="agent-runs"
        rows={days}
        updates={{ source: daysHere(days, (day) => day.day, ({ succeeded, failed }) => ({ succeeded, failed })), lines: [countLine("succeeded", tu("succeeded"), formatCount), countLine("failed", tu("failed"), formatCount)], together: together([countLine("succeeded", tu("succeeded"), formatCount), countLine("failed", tu("failed"), formatCount)], tg("together")) }}
      >
      {({ google, top }) => (
      <div className="flex gap-3" style={{ paddingTop: top(0) }}>
        {/* The scale. Without it the bars are decoration: you can see that one
            day is taller than another but not read a number off either. */}
        <div className="flex flex-col justify-between font-mono text-[10.5px] text-muted tabular-nums text-right shrink-0 min-w-[26px]">
          {buildAxisTicks(tallest).map((tick) => (
            <span key={tick}>{formatCount(tick)}</span>
          ))}
        </div>

        <div
          ref={measure}
          className="flex-1 flex items-end gap-1.5 relative"
          style={{
            height: `${PLOT_HEIGHT}px`,
            backgroundImage:
              "repeating-linear-gradient(to top, transparent, transparent calc(25% - 1px), var(--color-border-dim) calc(25% - 1px), var(--color-border-dim) 25%)",
            backgroundSize: `100% ${PLOT_HEIGHT}px`,
            backgroundPosition: "bottom left",
            backgroundRepeat: "no-repeat",
          }}
        >
          <ColumnUpdates google={google} plot={{ left: 0, right: width, top: 0, axis: PLOT_HEIGHT }} width={width} height={PLOT_HEIGHT} />
          {series.map((day) => {
            const failedHeight = Math.round((day.failed / tallest) * PLOT_HEIGHT);
            const succeededHeight = Math.round((day.succeeded / tallest) * PLOT_HEIGHT);
            const changed = changedDays.has(day.dayStartMs);

            return (
              <div key={day.dayStartMs} className="flex-1 flex flex-col justify-end min-w-0 group relative h-full">
                {/* The setup change reads as a line through the chart with plain words on it, no filled box (AGENTS.md:
                    "No pills"). A bare dot beside the day name told nobody
                    anything. */}
                {changed && (
                  <>
                    <span className="absolute -left-[3px] top-0 bottom-6 w-[2px] bg-brand/60 pointer-events-none" />
                    {labelledChangeDays.has(day.dayStartMs) && (
                      <span className="absolute -top-1 left-0 -translate-x-1/2 z-20 whitespace-nowrap bg-background px-1 text-[10.5px] text-brand">
                        {t("settingsChanged")}
                      </span>
                    )}
                  </>
                )}

                <div className={`opacity-0 group-hover:opacity-100 transition-opacity absolute bottom-full mb-1 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap px-2 py-1 text-[11px] text-foreground ${MENU_PANEL}`}>
                  {t("tooltip", { formatted: formatCount(day.total), count: day.total })}
                  {day.failed > 0 ? t("tooltipFailed", { count: formatCount(day.failed) }) : ""}
                </div>

                {day.failed > 0 && (
                  <>
                    <span
                      className="text-[10px] leading-none text-warning tabular-nums text-center truncate mb-1"
                      title={t("failedCount", { formatted: formatCount(day.failed), count: day.failed })}
                    >
                      {formatCount(day.failed)}
                    </span>
                    <div
                      className="bg-warning"
                      style={{ ...FAILED_HATCH, height: `${Math.max(failedHeight, 3)}px` }}
                    />
                  </>
                )}
                {day.succeeded > 0 && (
                  <div
                    className={`bg-info ${day.failed > 0 ? "border-t-2 border-background" : ""}`}
                    style={{ height: `${Math.max(succeededHeight, 3)}px` }}
                  />
                )}
                {day.total === 0 && <div className="h-[2px] bg-border-dim" />}

              </div>
            );
          })}
        </div>
      </div>
      )}
      </DatedChart>

      <div className="flex gap-3">
        <span className="shrink-0 min-w-[26px]" aria-hidden="true" />
        <div className="flex-1 flex gap-1.5">
          {series.map((day) => (
            <span
              key={day.dayStartMs}
              className="flex-1 min-w-0 text-[10.5px] text-muted text-center truncate"
            >
              {formatDayLabel(day.dayStartMs, locale)}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

function FailureGroups({
  number,
  analytics,
  now,
  onOpenRun,
}: {
  number: number;
  analytics: Analytics;
  now: number;
  onOpenRun: (runId: Id<"agentRuns">) => void;
}) {
  const t = useTranslations("admin.agents.details.observability.dashboard.failures");
  const tLabels = useTranslations("admin.agents.labels");
  const label = (ref: LabelRef) => tLabels(ref.key, ref.params);
  const groups = analytics.failureGroups.slice(0, 5);

  return (
    <section className="flex flex-col gap-4">
      <SectionBar number={number} title={t("title")} description={t("hint")} />

      {groups.length === 0 ? (
        <p className="text-[13px] text-secondary">
          {t("none")}
        </p>
      ) : (
        <div className="flex flex-col">
          {groups.map((group, index) => (
            <div
              key={group.failureKey}
              className="flex items-start gap-3 py-3 border-t border-line-faint first:border-t-0 first:pt-0"
            >
              {/* The worst one is red; the rest are amber. All-red made every
                  row read as equally urgent, which is the same as none of them
                  reading as urgent.
                  Red against amber is a hard pair for the reader this platform
                  is built for, so the rank is carried by the word below and the
                  colour only agrees with it. */}
              <span
                className={`w-1 self-stretch shrink-0 ${
                  index === 0 ? "bg-destructive" : "bg-warning"
                }`}
              />
              <div className="flex-1 min-w-0">
                <p className="text-[13.5px] font-medium text-foreground">
                  {group.label}
                  {index === 0 && (
                    <StatusLabel tone="danger" className="ml-2 align-middle">
                      {t("worst")}
                    </StatusLabel>
                  )}
                </p>
                <p className="text-[11.5px] text-muted mt-0.5">
                  {t("started", { first: label(formatRelativeTime(group.firstSeenAt, now)), last: label(formatRelativeTime(group.lastSeenAt, now)) })}
                </p>
                {group.runIds.length > 0 && (
                  /* Raw: an inline text link, not a button shape — no kit variant is a bare link. */
                  <button
                    type="button"
                    onClick={() => onOpenRun(group.runIds[0] as Id<"agentRuns">)}
                    className="text-[11.5px] text-brand hover:underline mt-1"
                  >
                    {t("seeJob")}
                  </button>
                )}
              </div>
              <TagLabel className="shrink-0">
                {t("jobs", { formatted: formatCount(group.count), count: group.count })}
              </TagLabel>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function ToolReliability({
  number,
  analytics,
  toolNameByHandler,
}: {
  number: number;
  analytics: Analytics;
  toolNameByHandler: Map<string, string>;
}) {
  const t = useTranslations("admin.agents.details.observability.dashboard.tools");
  const tools = analytics.toolStats.slice(0, 6);

  return (
    <section className="flex flex-col gap-4">
      <SectionBar number={number} title={t("title")} description={t("hint")} />

      <CompactList
        rows={tools}
        rowKey={(tool) => tool.handlerMapping}
        dividers="rule"
        empty={t("empty")}
        columns={[
          {
            key: "tool",
            header: t("columns.tool"),
            className: "px-0 pr-3 py-2.5 text-foreground truncate max-w-0",
            cell: (tool) => (
              <>
                {describeToolName(tool.handlerMapping, toolNameByHandler)}
                {tool.notImplemented > 0 && (
                  <span className="block text-[11px] text-warning mt-0.5">
                    {t("notConnected", { count: formatCount(tool.notImplemented) })}
                  </span>
                )}
              </>
            ),
          },
          {
            key: "used",
            header: t("columns.used"),
            align: "right",
            className: "px-0 pr-4 py-2.5 w-[58px] font-mono tabular-nums text-secondary",
            cell: (tool) => formatCount(tool.calls),
          },
          {
            key: "worked",
            header: t("columns.worked"),
            align: "right",
            className: "px-0 pr-4 py-2.5 w-[128px]",
            cell: (tool) => {
              const rate = tool.calls > 0 ? tool.successes / tool.calls : 0;
              const struggling = rate < 0.95;

              return (
                <div className="flex items-center gap-2">
                  <span className="h-[5px] flex-1 bg-border-dim overflow-hidden min-w-[30px]">
                    <span
                      className={`block h-full ${struggling ? "bg-warning" : "bg-info"}`}
                      style={{ width: `${Math.round(rate * 100)}%` }}
                    />
                  </span>
                  {struggling && (
                    <span className="flex items-center text-warning shrink-0" title={t("failsOften")}>
                      <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span className="sr-only">{t("failsOften")}</span>
                    </span>
                  )}
                  <span className="font-mono text-[11.5px] text-secondary tabular-nums w-[38px] text-right">
                    {formatPercent(rate)}
                  </span>
                </div>
              );
            },
          },
          {
            key: "usually",
            header: t("columns.usually"),
            align: "right",
            className: "px-0 py-2.5 w-[58px] font-mono tabular-nums text-secondary",
            cell: (tool) => (tool.typicalMs > 0 ? formatDuration(tool.typicalMs) : "\u2014"),
          },
        ]}
      />
    </section>
  );
}

function LatestJobs({
  number,
  runs,
  isLoading,
  canLoadMore,
  onLoadMore,
  now,
  onOpenRun,
  onSeeAll,
}: {
  number: number;
  runs: Doc<"agentRuns">[];
  isLoading: boolean;
  canLoadMore: boolean;
  onLoadMore: () => void;
  now: number;
  onOpenRun: (runId: Id<"agentRuns">) => void;
  onSeeAll: () => void;
}) {
  const t = useTranslations("admin.agents.details.observability.dashboard.latest");
  const tLabels = useTranslations("admin.agents.labels");
  const label = (ref: LabelRef) => tLabels(ref.key, ref.params);
  const latest = runs;

  return (
    <section className="flex flex-col gap-4">
      <SectionBar
        number={number}
        title={t("title")}
        description={t("hint")}
        action={(
          <Button variant="ghost" onClick={onSeeAll} className="shrink-0">
            {t("seeAll")}
          </Button>
        )}
      />

      {isLoading ? (
        <div className="py-10 flex items-center justify-center text-muted">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
      ) : latest.length === 0 ? (
        <div className="border border-line px-4 py-8 text-center text-[13px] text-secondary">
          {t("none")}
        </div>
      ) : (
        <div className="flex flex-col">
          {latest.map((run) => (
            /* Raw: a whole list row is the hit target — a layout, not a button recipe. */
            <button
              key={run._id}
              type="button"
              onClick={() => onOpenRun(run._id)}
              className="flex items-center gap-3 py-3 border-t border-line-faint first:border-t-0 first:pt-0 text-left group min-w-0"
            >
              <RunStatusLabel status={run.status} continued={Boolean(run.continuedByRunId)} />
              <span className="flex-1 min-w-0">
                <span className="block text-[13.5px] text-foreground truncate">{run.objective}</span>
                <span className="block text-[11.5px] text-muted truncate">
                  {label(describeTrigger(run.triggerType))} · {label(formatRelativeTime(run.startedAt, now))}
                  {run.error ? ` · ${run.error}` : ""}
                </span>
              </span>
              <span className="font-mono text-[11.5px] text-secondary tabular-nums whitespace-nowrap shrink-0">
                {run.completedAt
                  ? run.completedAt - run.startedAt === 0
                    ? t("underASecond")
                    : formatDuration(run.completedAt - run.startedAt)
                  : "—"}
                {run.costUsd !== undefined ? ` · ${formatMoney(run.costUsd)}` : ""}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-muted group-hover:text-foreground transition-colors shrink-0" />
            </button>
          ))}
          {canLoadMore && (
            <Button variant="outline" onClick={onLoadMore} className="mt-3 self-center">
              {t("showMore")}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

/**
 * A run's status, as the house pill.
 *
 * This was a local `StatusLabel`, which shadowed the kit's own atom of that name:
 * anyone reading this file saw a familiar name and got something else. It also
 * re-derived its own colour per status, which is the habit `toneForStatus`
 * exists to end — eighteen such helpers once split FAILED between red and rose
 * depending on which file you opened, and left the Aesthetics screen's status
 * colours controlling nothing.
 *
 * One judgement here is genuinely local and stays. A run that handed its queue
 * to the next run reports FAILED, and red taught people to distrust a healthy
 * job; a handover reads as information. It turns on a second prop, so no shared
 * status map can express it.
 */
function RunStatusLabel({ status, continued = false }: { status: string; continued?: boolean }) {
  const tLabels = useTranslations("admin.agents.labels");
  const statusRef = describeRunStatus(status, continued);
  const tone = status === "FAILED" && continued ? "info" : toneForStatus(status);

  return (
    <StatusLabel
      tone={tone}
      icon={status === "PENDING_APPROVAL" ? "approval" : undefined}
      // Fixed width so every job title on the list starts at the same place.
      // Labels sized to their own text made the column ragged and hard to scan.
      className="w-[112px] shrink-0"
    >
      {tLabels(statusRef.key, statusRef.params)}
    </StatusLabel>
  );
}
