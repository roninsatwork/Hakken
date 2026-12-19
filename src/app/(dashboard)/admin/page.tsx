"use client";

import { countLine, daysHere } from "@/src/ui/components/charts/ChartUpdates";
import { inSentence } from "@/src/lib/inSentence";
import type { ReactNode } from "react";
import {
  CHART_COMPARATOR_GREY,
  CHART_ENGAGEMENT_NONE,
  CHART_ENGAGEMENT_RAMP,
  CHART_PRIMARY_BLUE,
} from "@/src/ui/components/charts/chartPalette";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Activity, AlertTriangle, BarChart3, CircleDollarSign, Layers, LayoutDashboard, ListChecks, MailPlus, Users } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import { Notice } from "@/src/ui/components/screens/Notice";
import { ArrowLink } from "@/src/ui/components/screens/ArrowLink";
import { CompactList } from "@/src/ui/components/screens/CompactList";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import type { StatusTone } from "@/src/ui/components/screens/statusTone";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import { CHART_CURSOR, ChartTooltipSurface } from "@/src/ui/components/charts/ChartTooltip";
import { ChartReveal, revealKey } from "@/src/ui/components/screens/ChartReveal";

const DatedChart = dynamic(() => import("@/src/ui/components/charts/DatedChart").then((module) => module.DatedChart));
const Area = dynamic(() => import("recharts").then((module) => module.Area));
const AreaChart = dynamic(() => import("recharts").then((module) => module.AreaChart));
const Bar = dynamic(() => import("recharts").then((module) => module.Bar));
const BarChart = dynamic(() => import("recharts").then((module) => module.BarChart));
const CartesianGrid = dynamic(() => import("recharts").then((module) => module.CartesianGrid));
const Line = dynamic(() => import("recharts").then((module) => module.Line));
const LineChart = dynamic(() => import("recharts").then((module) => module.LineChart));
const ResponsiveContainer = dynamic(() => import("recharts").then((module) => module.ResponsiveContainer));
const RechartsTooltip = dynamic(() => import("recharts").then((module) => module.Tooltip));
const XAxis = dynamic(() => import("recharts").then((module) => module.XAxis));
const YAxis = dynamic(() => import("recharts").then((module) => module.YAxis));
const PlanDistributionChart = dynamic(() =>
  import("./_components/PlanDistributionChart").then((module) => module.PlanDistributionChart)
);

type ClientState = "HEALTHY" | "NEEDS_ATTENTION" | "UNUSED";

type PortfolioRow = {
  companyId: Id<"companies">;
  name: string;
  planName?: string;
  mrrGBP: number;
  people: number;
  activeRecently: number;
  quiet: number;
  state: ClientState;
};

type PlatformOverview = {
  windowDays: number;
  coverage: { complete: boolean; incomplete: string[] };
  clients: { total: number; healthy: number; needsAttention: number; unused: number };
  money: { projectedMrrGBP: number; aiSpendUsd: number; spendAsPercentOfRevenue: number | null };
  seats: { total: number; active: number; utilisation: number };
  todo: { pendingInvitations: number; companiesWithNoPlan: number };
  planDistribution: Array<{ name: string; companies: number }>;
  daily: Array<{ day: string; questions: number; aiCalls: number; spendUsd: number }>;
  signInBands: Array<{
    day: string;
    didNotSignIn: number;
    oneSession: number;
    twoSessions: number;
    threeSessions: number;
    fourSessions: number;
    fivePlusSessions: number;
  }>;
  portfolio: PortfolioRow[];
};

/**
 * The sign-in bands: an ordinal ramp, one hue light to dark, in order.
 *
 * "Four sessions" is more than "two", not a different kind of thing, so
 * categorical hues would misdescribe it. The steps are validated against this
 * card's own surface rather than eyeballed, and the neutral is the people who
 * did not sign in — without whom one active person looks like full adoption.
 */
const SIGN_IN_BANDS = [
  { key: "didNotSignIn", labelKey: "bands.didNotSignIn", fill: CHART_ENGAGEMENT_NONE },
  { key: "oneSession", labelKey: "bands.oneSession", fill: CHART_ENGAGEMENT_RAMP[0] },
  { key: "twoSessions", labelKey: "bands.twoSessions", fill: CHART_ENGAGEMENT_RAMP[1] },
  { key: "threeSessions", labelKey: "bands.threeSessions", fill: CHART_ENGAGEMENT_RAMP[2] },
  { key: "fourSessions", labelKey: "bands.fourSessions", fill: CHART_ENGAGEMENT_RAMP[3] },
  { key: "fivePlusSessions", labelKey: "bands.fivePlusSessions", fill: CHART_ENGAGEMENT_RAMP[4] },
] as const;

/** Two unrelated series, so two categorical slots rather than one ramp. */
const ACTIVITY_SERIES = [
  { key: "questions", labelKey: "series.questions", stroke: CHART_PRIMARY_BLUE },
  { key: "aiCalls", labelKey: "series.aiCalls", stroke: CHART_COMPARATOR_GREY },
] as const;

const STATE_LABEL_KEYS: Record<ClientState, string> = {
  HEALTHY: "state.healthy",
  NEEDS_ATTENTION: "state.needsAttention",
  UNUSED: "state.unused",
};

// A state is a `StatusLabel`: its icon's shape and its words carry it, never the colour alone.
const STATE_TONES: Record<ClientState, StatusTone> = {
  HEALTHY: "success",
  NEEDS_ATTENTION: "warning",
  UNUSED: "neutral",
};

const formatCount = (value: number) => value.toLocaleString("en-GB");

const AXIS_TICK = { fontSize: 11, fill: "var(--color-muted)" } as const;

function formatDay(day: string, locale = "en-GB") {
  return new Date(`${day}T00:00:00Z`)
    .toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" });
}

/**
 * Two currencies meet on this screen, and only this screen.
 *
 * Plan prices are set in pounds (`plans.priceGBP`) and are genuinely pounds.
 * Model spend is the provider's own published dollar price and nothing converts
 * it. They used to agree only because spend was multiplied by a hardcoded 0.78
 * on the way here — a guessed rate, in front of a figure the rest of the product
 * already showed in dollars.
 *
 * So each number now carries the sign it is actually denominated in. The
 * percentage beside them is the one thing that cannot be made honest without a
 * real exchange rate; it is flagged rather than quietly restated.
 */
function formatRevenue(value: number) {
  return `£${value.toFixed(2)}`;
}

function formatSpend(value: number) {
  return `$${value.toFixed(2)}`;
}

/**
 * One part of the page in the new look (docs/plans/active/admin-new-look-plan-2026-12-17.md, step 2): a numbered
 * `SectionBar`, its line under it, then the part itself at full width with nothing behind it. It was a rounded,
 * see-through card, two to a row.
 */
function DashboardPart({ number, icon, title, description, action, children }: {
  number: number;
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-[22px]" aria-label={title}>
      <SectionBar number={number} icon={icon} title={title} description={description} action={action} />
      {children}
    </section>
  );
}

function SignInTooltip({ active, payload, label }: {
  active?: boolean;
  payload?: Array<{ dataKey?: string | number; value?: number }>;
  label?: string;
}) {
  const t = useTranslations("admin.overview.dashboard");
  const locale = useLocale();
  if (!active || !payload?.length) return null;
  const rows = SIGN_IN_BANDS
    .map((band) => ({ band, value: payload.find((entry) => entry.dataKey === band.key)?.value ?? 0 }))
    .filter((row) => row.value > 0);
  return (
    <ChartTooltipSurface heading={label ? formatDay(label, locale) : ""}>
      {rows.map((row) => (
        <div key={row.band.key} className="flex items-center gap-2 text-[12px] text-secondary">
          <span className="h-2.5 w-2.5" style={{ backgroundColor: row.band.fill }} />
          {t("charts.signInTooltipRow", { count: row.value, band: t(row.band.labelKey).toLowerCase() })}
        </div>
      ))}
    </ChartTooltipSurface>
  );
}

function ActivityTooltip({ active, payload, label }: {
  active?: boolean;
  payload?: Array<{ dataKey?: string | number; value?: number }>;
  label?: string;
}) {
  const t = useTranslations("admin.overview.dashboard");
  const locale = useLocale();
  if (!active || !payload?.length) return null;
  return (
    <ChartTooltipSurface heading={label ? formatDay(label, locale) : ""}>
      {ACTIVITY_SERIES.map((series) => (
        <div key={series.key} className="flex items-center gap-2 text-[12px] text-secondary">
          <span className="h-2.5 w-2.5" style={{ backgroundColor: series.stroke }} />
          {payload.find((entry) => entry.dataKey === series.key)?.value ?? 0} · {t(series.labelKey).toLowerCase()}
        </div>
      ))}
    </ChartTooltipSurface>
  );
}

function SpendTooltip({ active, payload, label }: {
  active?: boolean;
  payload?: Array<{ value?: number }>;
  label?: string;
}) {
  const t = useTranslations("admin.overview.dashboard");
  const locale = useLocale();
  if (!active || !payload?.length) return null;
  return (
    <ChartTooltipSurface heading={label ? formatDay(label, locale) : ""}>
      <div className="text-[12px] text-secondary">{t("charts.spentTooltip", { amount: formatSpend(payload[0]?.value ?? 0) })}</div>
    </ChartTooltipSurface>
  );
}

/**
 * How the business is doing, and which client needs attention today.
 *
 * What was here reported tokens, model mix and provider mix — the same view the
 * per-company AI Usage screen gives, aggregated, and an answer to neither
 * question a platform owner opens the front page to ask. Its headline figures
 * were also wrong: they came from a counter only ever incremented on create, so
 * it read nought companies while companies plainly existed.
 */
export default function AdminDashboardPage() {
  const tu = useTranslations("sites.googleUpdates.nouns");
  const t = useTranslations("admin.overview.dashboard");
  const locale = useLocale();
  const formatDayTick = (day: string) => formatDay(day, locale);
  const { platformName } = useSystemSettings();
  const router = useRouter();
  const overview = useQuery(api.platformOverview.getPlatformOverview, {}) as PlatformOverview | undefined;

  const clients = overview?.clients;
  const portfolio = overview?.portfolio ?? [];
  const needsAction = (overview?.todo.pendingInvitations ?? 0) + (overview?.todo.companiesWithNoPlan ?? 0);
  const allWell = clients !== undefined && clients.needsAttention === 0 && clients.unused === 0;

  const headline = !overview
    ? t("headline.loading")
    : clients!.total === 0
      ? t("headline.noClients")
      : allWell
        ? t("headline.allHealthy", { count: clients!.total })
        : [
          t("headline.healthyOf", { healthy: clients!.healthy, total: clients!.total }),
          clients!.needsAttention > 0 ? t("headline.needAttention", { count: clients!.needsAttention }) : null,
          clients!.unused > 0 ? t("headline.nobodyAdded", { count: clients!.unused }) : null,
        ].filter(Boolean).join(" · ") + ".";

  // The parts are numbered down the page; Plans shows only when a plan has a client, so the ones under it count on.
  const clientsNumber = overview && overview.planDistribution.length > 0 ? 5 : 4;
  const todoRows = overview
    ? [
      overview.todo.pendingInvitations > 0
        ? {
          key: "invites",
          href: "/admin/users/invite",
          icon: <MailPlus />,
          title: t("todo.invitesTitle", { count: overview.todo.pendingInvitations }),
          sub: t("todo.invitesSub", { platformName }),
          cta: t("todo.invitesCta"),
        }
        : null,
      overview.todo.companiesWithNoPlan > 0
        ? {
          key: "noPlan",
          href: "/admin/companies",
          icon: <AlertTriangle />,
          title: t("todo.noPlanTitle", { count: overview.todo.companiesWithNoPlan }),
          sub: t("todo.noPlanSub"),
          cta: t("todo.noPlanCta"),
        }
        : null,
    ].filter((row): row is NonNullable<typeof row> => row !== null)
    : [];

  return (
    <div className="flex w-full flex-col gap-9 pb-12">
      <PageHeader
        divider
        icon={<LayoutDashboard className="h-6 w-6 text-brand" />}
        title={t("header.title")}
        description={t("header.description")}
      />

      {overview ? (
        // How the clients are, in a notice: all well, or something to look at (docs/design-system/components/NoticeTones).
        <Notice tone={allWell ? "done" : "warning"}>
          <span className="font-medium">{headline}</span>
        </Notice>
      ) : null}

      {/* A month too busy to read in one pass used to look like a quiet one.
          The figures still show — they are directionally true and refusing the
          screen helps nobody — but they no longer claim to be exact. */}
      {overview && !overview.coverage.complete ? (
        <Notice>
          <span className="flex flex-col gap-0.5">
            <span className="font-medium">{t("coverage.title")}</span>
            <span className="text-secondary">{t("coverage.body", { windowDays: overview.windowDays })}</span>
          </span>
        </Notice>
      ) : null}

      {overview ? (
        // Three figures in a row inside thin lines, each opening the list behind its number.
        <FigureRow columns={3}>
          {/* Revenue against what it costs to serve. A bare revenue figure hides
              the margin, which is the number that decides whether this works. */}
          <Figure
            label={t("cards.revenueTitleShort")} about={t("cards.revenueTitle")}
            href="/admin/settings/plans"
            value={formatRevenue(overview.money.projectedMrrGBP)}
            detail={
              <span className="text-secondary">
                {overview.money.spendAsPercentOfRevenue === null
                  ? t("cards.spendNoPlans", { spend: formatSpend(overview.money.aiSpendUsd) })
                  : t("cards.spendPercent", { spend: formatSpend(overview.money.aiSpendUsd), percent: overview.money.spendAsPercentOfRevenue })}
              </span>
            }
          />
          <Figure
            label={t("cards.seatsTitle")}
            href="/admin/users"
            value={<>{overview.seats.active} <span className="font-sans text-[16px] font-normal tracking-normal text-muted">{t("cards.seatsOf", { total: overview.seats.total })}</span></>}
            detail={<span className="text-secondary">{t("cards.seatsUsed", { utilisation: overview.seats.utilisation, days: overview.windowDays })}</span>}
          />
          <Figure
            label={t("cards.attentionTitleShort")} about={t("cards.attentionTitle")}
            href="/admin/companies"
            value={clients!.needsAttention}
            detail={<span className="text-secondary">{t("cards.attentionSub", { platformName })}</span>}
          />
        </FigureRow>
      ) : null}

      {/* Every chart full width, one under the other, as on every page (AGENTS.md). */}
      {overview ? (
        <>
          <DashboardPart
            number={1}
            icon={<Activity />}
            title={t("charts.activityTitle")}
            description={t("charts.activityDescription", { days: overview.windowDays })}
          >
            <div className="w-full">
              <DatedChart name="admin-activity" rows={overview.daily} updates={{ source: daysHere(overview.daily, (day) => day.day, ({ questions, aiCalls }) => ({ questions, aiCalls })), lines: ACTIVITY_SERIES.map((series) => countLine(series.key, t(series.labelKey).toLowerCase(), formatCount)) }}>
                {({ top, axis, lengths }) => (
                  <ChartReveal replay={revealKey(overview.daily, "day")}>
                    <ResponsiveContainer width="100%" height={220}>
                      <LineChart data={overview.daily} margin={{ top: top(4), right: 8, bottom: 0, left: -18 }}>
                        <CartesianGrid stroke="var(--color-border-dim)" strokeDasharray="3 3" vertical={false} />
                        <XAxis {...axis} dataKey="day" tickFormatter={formatDayTick} tick={AXIS_TICK} tickLine={false} axisLine={false} minTickGap={24} />
                        <YAxis allowDecimals={false} tick={AXIS_TICK} tickLine={false} axisLine={false} />
                        <RechartsTooltip content={<ActivityTooltip />} />
                        {ACTIVITY_SERIES.map((series) => (
                          <Line
                            key={series.key}
                            type="monotone"
                            dataKey={series.key}
                            stroke={series.stroke}
                            strokeWidth={2}
                            dot={false}
                            isAnimationActive={false}
                          />
                        ))}
                        {lengths}
                      </LineChart>
                    </ResponsiveContainer>
                  </ChartReveal>
                )}
              </DatedChart>
            </div>
          </DashboardPart>

          <DashboardPart
            number={2}
            icon={<CircleDollarSign />}
            title={t("charts.spendTitle")}
            description={t("charts.spendDescription", { days: overview.windowDays })}
          >
            <div className="w-full">
              <DatedChart name="admin-spend" rows={overview.daily} updates={{ source: daysHere(overview.daily, (day) => day.day, ({ spendUsd }) => ({ spendUsd })), lines: [countLine("spendUsd", inSentence(t("charts.spendTitle")), formatSpend)] }}>
                {({ top, axis, lengths }) => (
                  <ChartReveal replay={revealKey(overview.daily, "day")}>
                    <ResponsiveContainer width="100%" height={220}>
                      <AreaChart data={overview.daily} margin={{ top: top(4), right: 8, bottom: 0, left: -8 }}>
                        <defs>
                          <linearGradient id="platform-spend" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={CHART_PRIMARY_BLUE} stopOpacity={0.35} />
                            <stop offset="100%" stopColor={CHART_PRIMARY_BLUE} stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke="var(--color-border-dim)" strokeDasharray="3 3" vertical={false} />
                        <XAxis {...axis} dataKey="day" tickFormatter={formatDayTick} tick={AXIS_TICK} tickLine={false} axisLine={false} minTickGap={24} />
                        <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} tickFormatter={(value: number) => `$${value.toFixed(2)}`} />
                        <RechartsTooltip content={<SpendTooltip />} />
                        {/* One series, so the title names it and no legend is needed. */}
                        <Area
                          type="monotone"
                          dataKey="spendUsd"
                          stroke={CHART_PRIMARY_BLUE}
                          strokeWidth={2}
                          fill="url(#platform-spend)"
                          isAnimationActive={false}
                        />
                        {lengths}
                      </AreaChart>
                    </ResponsiveContainer>
                  </ChartReveal>
                )}
              </DatedChart>
            </div>
          </DashboardPart>
        </>
      ) : null}

      {overview ? (
        <DashboardPart
          number={3}
          icon={<BarChart3 />}
          title={t("charts.signInsTitle")}
          description={t("charts.signInsDescription", { days: overview.windowDays })}
        >
          <div className="w-full">
            <DatedChart name="admin-sign-ins" rows={overview.signInBands} updates={{
                source: daysHere(overview.signInBands, (day) => day.day, (day) => Object.fromEntries(SIGN_IN_BANDS.map((band) => [band.key, day[band.key]]))),
                // Every band but the people who didn't sign in, as an average a day: the same person on two days is one.
                lines: [countLine("signedIn", tu("signedIn"), (value) => value.toFixed(1), { aDay: true, count: (parts) => SIGN_IN_BANDS.reduce((sum, band) => (band.key === "didNotSignIn" ? sum : sum + (parts[band.key] ?? 0)), 0) })],
              }}>
              {({ top, axis, lengths }) => (
                <ChartReveal replay={revealKey(overview.signInBands, "day")} motion="rise">
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={overview.signInBands} margin={{ top: top(4), right: 8, bottom: 0, left: -18 }}>
                      <CartesianGrid stroke="var(--color-border-dim)" strokeDasharray="3 3" vertical={false} />
                      <XAxis {...axis} dataKey="day" tickFormatter={formatDayTick} tick={AXIS_TICK} tickLine={false} axisLine={false} minTickGap={24} />
                      <YAxis allowDecimals={false} tick={AXIS_TICK} tickLine={false} axisLine={false} />
                      <RechartsTooltip cursor={CHART_CURSOR} content={<SignInTooltip />} />
                      {SIGN_IN_BANDS.map((band) => (
                        <Bar
                          key={band.key}
                          dataKey={band.key}
                          stackId="signIns"
                          fill={band.fill}
                          stroke="var(--color-card)"
                          strokeWidth={2}
                          isAnimationActive={false}
                        />
                      ))}
                      {lengths}
                    </BarChart>
                  </ResponsiveContainer>
                </ChartReveal>
              )}
            </DatedChart>
          </div>
        </DashboardPart>
      ) : null}

      {overview && overview.planDistribution.length > 0 ? (
        <DashboardPart
          number={4}
          icon={<Layers />}
          title={t("charts.plansTitle")}
          description={t("charts.plansDescription")}
          action={<ArrowLink href="/admin/settings/plans">{t("charts.managePlans")}</ArrowLink>}
        >
          <PlanDistributionChart
            data={overview.planDistribution}
            noPlanName="No plan"
            noPlanFill={CHART_ENGAGEMENT_NONE}
            planFill={CHART_PRIMARY_BLUE}
            unitLabel={(count) => t("charts.plansTooltipUnit", { count })}
          />
        </DashboardPart>
      ) : null}

      <DashboardPart number={clientsNumber} icon={<Users />} title={t("clients.title")}>
        <DataTable
          rows={overview === undefined ? undefined : portfolio}
          rowKey={(client) => client.companyId}
          // The whole row opens the client, and ends in an arrow (docs/design-system/README.md).
          onRowClick={(client) => router.push(`/admin/companies/${client.companyId}`)}
          empty={{ icon: <LayoutDashboard className="h-8 w-8 text-muted/30" />, label: t("clients.empty") }}
          footer={{
            mode: "paged",
            page: 1,
            totalPages: 1,
            totalCount: portfolio.length,
            pageSize: Math.max(portfolio.length, 1),
            isLoading: overview === undefined,
            onPageChange: () => {},
            labels: {
              empty: t("clients.empty"),
              showing: (_start, _end, total) => t("clients.showing", { count: total }),
            },
          }}
          columns={[
            {
              key: "client",
              header: t("clients.columnClient"),
              // One line a row (AGENTS.md, the table rule): the plan has its own column rather than a line under the name.
              cell: (client) => <span className="text-[13px] font-medium text-foreground">{client.name}</span>,
            },
            {
              key: "plan",
              header: t("clients.columnPlan"),
              cell: (client) => <span className="text-[13px] text-secondary">{client.planName ?? t("clients.noPlan")}</span>,
            },
            {
              key: "state",
              header: t("clients.columnState"),
              cell: (client) => (
                <StatusLabel tone={STATE_TONES[client.state]} size="md">
                  {t(STATE_LABEL_KEYS[client.state])}
                </StatusLabel>
              ),
            },
            {
              key: "active",
              header: t("clients.columnActive"),
              cell: (client) => (
                <span className="text-[13px] text-secondary">
                  {t("clients.activeOf", { active: client.activeRecently, people: client.people })}
                </span>
              ),
            },
            {
              key: "quiet",
              header: t("clients.columnQuiet"),
              cell: (client) => <span className="text-[13px] text-secondary">{client.quiet}</span>,
            },
            {
              key: "revenue",
              header: t("clients.columnRevenue"),
              cell: (client) => (
                <span className="text-[13px] text-secondary">{formatRevenue(client.mrrGBP)}</span>
              ),
            },
          ]}
        />
      </DashboardPart>

      {/* Only when there is something to do. A permanent panel of zeroes is the
          fault this whole pass has been removing. */}
      {overview && needsAction > 0 ? (
        <DashboardPart number={clientsNumber + 1} icon={<ListChecks />} title={t("todo.title")}>
          {/* Each a row that opens where it's done, in one thin line (docs/design-system/components/CompactList). */}
          <CompactList
            framed
            rows={todoRows}
            rowKey={(row) => row.key}
            empty={null}
            rowLink={{ href: (row) => row.href, label: (row) => `${row.title}. ${row.cta}` }}
            columns={[
              {
                key: "what",
                cell: (row) => (
                  <span className="flex items-start gap-3">
                    <span className="mt-0.5 flex shrink-0 text-warning [&>svg]:h-4 [&>svg]:w-4">{row.icon}</span>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-[13px] font-medium text-foreground">{row.title}</span>
                      <span className="text-[12px] text-secondary">{row.sub}</span>
                    </span>
                  </span>
                ),
              },
              {
                key: "cta",
                align: "right",
                className: "whitespace-nowrap text-[13px] text-secondary",
                cell: (row) => row.cta,
              },
            ]}
          />
        </DashboardPart>
      ) : null}
    </div>
  );
}
