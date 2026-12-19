"use client";

import { countLine, daysHere } from "@/src/ui/components/charts/ChartUpdates";
import dynamic from "next/dynamic";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { ReactNode } from "react";
import { BarChart3, LayoutDashboard, MailPlus, MessageSquare, Users } from "lucide-react";
import {
  CHART_ENGAGEMENT_NONE,
  CHART_ENGAGEMENT_RAMP,
  CHART_PRIMARY_BLUE,
} from "@/src/ui/components/charts/chartPalette";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { cn } from "@/src/ui/lib/utils";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import { Notice } from "@/src/ui/components/screens/Notice";
import { ArrowLink } from "@/src/ui/components/screens/ArrowLink";
import { CompactList } from "@/src/ui/components/screens/CompactList";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import { useLocale, useTranslations } from "next-intl";
import { CHART_CURSOR, ChartTooltipSurface } from "@/src/ui/components/charts/ChartTooltip";
import { ChartReveal, revealKey } from "@/src/ui/components/screens/ChartReveal";

const DatedChart = dynamic(() => import("@/src/ui/components/charts/DatedChart").then((module) => module.DatedChart));
const Bar = dynamic(() => import("recharts").then((module) => module.Bar));
const BarChart = dynamic(() => import("recharts").then((module) => module.BarChart));
const CartesianGrid = dynamic(() => import("recharts").then((module) => module.CartesianGrid));
const Cell = dynamic(() => import("recharts").then((module) => module.Cell));
const ResponsiveContainer = dynamic(() => import("recharts").then((module) => module.ResponsiveContainer));
const RechartsTooltip = dynamic(() => import("recharts").then((module) => module.Tooltip));
const XAxis = dynamic(() => import("recharts").then((module) => module.XAxis));
const YAxis = dynamic(() => import("recharts").then((module) => module.YAxis));

type EngagementPerson = {
  userId: Id<"users">;
  name: string;
  email: string;
  isAdmin: boolean;
  lastSeenAt?: number;
  signIns: number;
  questions: number;
  agentRuns: number;
};

type EngagementDay = {
  day: string;
  didNotSignIn: number;
  oneSession: number;
  twoSessions: number;
  threeSessions: number;
  fourSessions: number;
  fivePlusSessions: number;
  questions: number;
};

type Engagement = {
  daysBack: number;
  people: { total: number; active: number; quiet: number };
  questions: { asked: number; byPeople: number };
  signIns: { total: number; onDays: number };
  invitations: { pending: number; accepted: number; revoked: number };
  daily: EngagementDay[];
  everyone: EngagementPerson[];
};

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * "3 days ago", not a timestamp. The gap is the point, not the date.
 * Returns a catalogue key (relative to `admin.companyDetails.dashboard`)
 * plus its parameters; the screen says the words.
 */
function describeLastSeen(lastSeenAt?: number) {
  if (!lastSeenAt) return { key: "lastSeen.never", params: undefined, stale: true };
  const days = Math.floor((Date.now() - lastSeenAt) / DAY_MS);
  if (days <= 0) return { key: "lastSeen.today", params: undefined, stale: false };
  if (days === 1) return { key: "lastSeen.yesterday", params: undefined, stale: false };
  return { key: "lastSeen.daysAgo", params: { days }, stale: days >= 14 };
}

/**
 * How often each person signed in, day by day.
 *
 * Every bar is the whole headcount: the people who signed in, banded by how
 * often, and the rest shown as not having signed in. Without that grey the one
 * active person in a team of eight looks like full adoption.
 *
 * The bands are an ordinal ramp — one hue, light to dark, in order — because
 * "four sessions" is more than "two", not a different kind of thing.
 * Categorical hues would say they were unrelated. The steps are validated
 * against this card's own surface.
 */
const SIGN_IN_BANDS = [
  { key: "didNotSignIn", labelKey: "bands.didNotSignIn", fill: CHART_ENGAGEMENT_NONE },
  { key: "oneSession", labelKey: "bands.oneSession", fill: CHART_ENGAGEMENT_RAMP[0] },
  { key: "twoSessions", labelKey: "bands.twoSessions", fill: CHART_ENGAGEMENT_RAMP[1] },
  { key: "threeSessions", labelKey: "bands.threeSessions", fill: CHART_ENGAGEMENT_RAMP[2] },
  { key: "fourSessions", labelKey: "bands.fourSessions", fill: CHART_ENGAGEMENT_RAMP[3] },
  { key: "fivePlusSessions", labelKey: "bands.fivePlusSessions", fill: CHART_ENGAGEMENT_RAMP[4] },
] as const;

function formatDay(day: string, locale = "en-GB") {
  const date = new Date(`${day}T00:00:00Z`);
  return date.toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" });
}

/**
 * One part of the page in the new look (docs/plans/active/admin-new-look-plan-2026-12-17.md, step 2): a numbered
 * `SectionBar`, its line under it, then the part at full width with nothing behind it. It was a rounded, see-through card.
 */
function DashboardPart({ number, icon, title, description, children }: {
  number: number;
  icon: ReactNode;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-[22px]" aria-label={title}>
      <SectionBar number={number} icon={icon} title={title} description={description} />
      {children}
    </section>
  );
}

function SignInTooltip({ active, payload, label }: {
  active?: boolean;
  payload?: Array<{ dataKey?: string | number; value?: number }>;
  label?: string;
}) {
  const tBands = useTranslations("admin.overview.dashboard");
  const locale = useLocale();
  if (!active || !payload?.length) return null;
  const rows = SIGN_IN_BANDS
    .map((band) => ({
      band,
      value: payload.find((entry) => entry.dataKey === band.key)?.value ?? 0,
    }))
    .filter((row) => row.value > 0);

  return (
    <ChartTooltipSurface heading={label ? formatDay(label, locale) : ""}>
      {rows.map((row) => (
        <div key={row.band.key} className="flex items-center gap-2 text-[12px] text-secondary">
          <span className="h-2.5 w-2.5" style={{ backgroundColor: row.band.fill }} />
          {tBands("charts.signInTooltipRow", { count: row.value, band: tBands(row.band.labelKey).toLowerCase() })}
        </div>
      ))}
    </ChartTooltipSurface>
  );
}

function QuestionsTooltip({ active, payload, label }: {
  active?: boolean;
  payload?: Array<{ value?: number }>;
  label?: string;
}) {
  const t = useTranslations("admin.companyDetails.dashboard");
  const locale = useLocale();
  if (!active || !payload?.length) return null;
  const value = payload[0]?.value ?? 0;
  return (
    <ChartTooltipSurface heading={label ? formatDay(label, locale) : ""}>
      <div className="text-[12px] text-secondary">{t("charts.questionsTooltip", { count: value })}</div>
    </ChartTooltipSurface>
  );
}

/**
 * A company's front page, about its people.
 *
 * What was here reported tokens, quota and provider spend under the heading
 * "Dashboard" — a billing view promising an account view. That moved to AI
 * Usage. This answers the question an account manager actually opens a company
 * to ask: who is using this, how often, and who has stopped.
 */
export default function CompanyDashboardPage() {
  const tu = useTranslations("sites.googleUpdates.nouns");
  const t = useTranslations("admin.companyDetails.dashboard");
  const locale = useLocale();
  const formatDayTick = (day: string) => formatDay(day, locale);
  const { platformName } = useSystemSettings();
  const params = useParams();
  const companyId = params.id as Id<"companies">;
  const router = useRouter();
  const engagement = useQuery(api.companyEngagement.getCompanyEngagement, { companyId }) as Engagement | undefined;

  const people = engagement?.people;
  const everyone = engagement?.everyone ?? [];
  const invitations = engagement?.invitations;

  const headline = !engagement
    ? t("headline.loading")
    : people!.total === 0
      ? t("headline.nobody")
      : people!.active === 0
        ? t("headline.noneActive", { total: people!.total, platformName, days: engagement.daysBack })
        : t("headline.active", { active: people!.active, total: people!.total, platformName, days: engagement.daysBack })
          + `${people!.quiet > 0 ? t("headline.andQuiet", { quiet: people!.quiet }) : ""}.`;

  return (
    <div className="flex w-full flex-col gap-9 pb-12">
      <PageHeader
        icon={<LayoutDashboard className="h-6 w-6 text-brand" />}
        title={t("header.title")}
        description={t("header.description", { platformName })}
      />

      {/* The answer in a sentence, before any number. The screen this replaces
          led with six counters and made the reader do the arithmetic. */}
      <p className="text-[15px] font-semibold text-foreground">{headline}</p>

      {engagement ? (
        // Three figures in a row inside thin lines, no box each (docs/design-system/components/Figure).
        <FigureRow columns={3}>
          <Figure
            label={t("cards.questionsAsked")}
            value={engagement.questions.asked}
            detail={<span className="text-secondary">{t("cards.byPeople", { count: engagement.questions.byPeople })}</span>}
          />
          {/* Ten sign-ins on one day is not ten days of use, so the days are
              what the number is judged against. */}
          <Figure
            label={t("cards.signIns")}
            value={engagement.signIns.total}
            detail={<span className="text-secondary">{t("cards.acrossDays", { count: engagement.signIns.onDays })}</span>}
          />
          <Figure
            label={t("cards.goneQuiet")}
            value={people!.quiet}
            detail={<span className="text-secondary">{t("cards.nothingRecorded", { days: engagement.daysBack })}</span>}
          />
        </FigureRow>
      ) : null}

      {engagement ? (
        <DashboardPart
          number={1}
          icon={<BarChart3 />}
          title={t("charts.signInsTitle")}
          description={t("charts.signInsDescription", { days: engagement.daysBack })}
        >
          {/* A numeric height, not a percentage: Recharts measures its parent,
              and a percentage of an unresolved height renders nothing on first
              paint. `quality-drift` guards this across every dashboard. */}
          <div className="w-full">
            <DatedChart name="company-sign-ins" rows={engagement.daily} updates={{
                source: daysHere(engagement.daily, (day) => day.day, (day) => Object.fromEntries(SIGN_IN_BANDS.map((band) => [band.key, day[band.key]]))),
                // Every band but the people who didn't sign in, as an average a day: the same person on two days is one.
                lines: [countLine("signedIn", tu("signedIn"), (value) => value.toFixed(1), { aDay: true, count: (parts) => SIGN_IN_BANDS.reduce((sum, band) => (band.key === "didNotSignIn" ? sum : sum + (parts[band.key] ?? 0)), 0) })],
              }}>
              {({ top, axis, lengths }) => (
                <ChartReveal replay={revealKey(engagement.daily, "day")} motion="rise">
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={engagement.daily} margin={{ top: top(4), right: 8, bottom: 0, left: -18 }}>
                      {/* Recessive: the data is the subject, the grid is scaffolding. */}
                      <CartesianGrid stroke="var(--color-border-dim)" strokeDasharray="3 3" vertical={false} />
                      <XAxis {...axis}
                        dataKey="day"
                        tickFormatter={formatDayTick}
                        tick={{ fontSize: 11, fill: "var(--color-muted)" }}
                        tickLine={false}
                        axisLine={false}
                        minTickGap={16}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: "var(--color-muted)" }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <RechartsTooltip cursor={CHART_CURSOR} content={<SignInTooltip />} />
                      {SIGN_IN_BANDS.map((band, index) => (
                        <Bar
                          key={band.key}
                          dataKey={band.key}
                          stackId="signIns"
                          fill={band.fill}
                          // A 2px surface gap between segments, and the top of the
                          // stack rounded rather than every segment.
                          stroke="var(--color-card)"
                          strokeWidth={2}
                          radius={index === SIGN_IN_BANDS.length - 1 ? [4, 4, 0, 0] : undefined}
                          // A dashboard should be readable the instant it is open, not
                          // after a bar race. It also means the chart draws the same
                          // whether or not the tab was in front when it loaded.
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

      {engagement ? (
        <DashboardPart
          number={2}
          icon={<MessageSquare />}
          title={t("charts.askingTitle")}
          description={t("charts.askingDescription", { platformName, days: engagement.daysBack })}
        >
          <div className="w-full">
            <DatedChart name="company-questions" rows={engagement.daily} updates={{ source: daysHere(engagement.daily, (day) => day.day, ({ questions }) => ({ questions })), lines: [countLine("questions", tu("questions"), (value) => value.toLocaleString("en-GB"))] }}>
              {({ top, axis, lengths }) => (
                <ChartReveal replay={revealKey(engagement.daily, "day")} motion="rise">
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={engagement.daily} margin={{ top: top(4), right: 8, bottom: 0, left: -18 }}>
                      <CartesianGrid stroke="var(--color-border-dim)" strokeDasharray="3 3" vertical={false} />
                      <XAxis {...axis}
                        dataKey="day"
                        tickFormatter={formatDayTick}
                        tick={{ fontSize: 11, fill: "var(--color-muted)" }}
                        tickLine={false}
                        axisLine={false}
                        minTickGap={16}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: "var(--color-muted)" }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <RechartsTooltip cursor={CHART_CURSOR} content={<QuestionsTooltip />} />
                      {/* One series, so no legend: the title names it. A day with
                          nothing asked is drawn in the recessive grey rather than
                          left blank, so the gap is visible as a gap. */}
                      <Bar dataKey="questions" isAnimationActive={false}>
                        {engagement.daily.map((entry) => (
                          <Cell key={entry.day} fill={entry.questions > 0 ? CHART_PRIMARY_BLUE : CHART_ENGAGEMENT_NONE} />
                        ))}
                      </Bar>
                      {lengths}
                    </BarChart>
                  </ResponsiveContainer>
                </ChartReveal>
              )}
            </DatedChart>
          </div>
        </DashboardPart>
      ) : null}

      <DashboardPart number={3} icon={<Users />} title={t("people.title")}>
        <DataTable
          rows={engagement === undefined ? undefined : everyone}
          rowKey={(person) => person.userId}
          // The whole row opens the person's own page, as the company's People list does.
          onRowClick={(person) => router.push(`/admin/users/${person.userId}`)}
          empty={{
            icon: <Users className="h-8 w-8 text-muted/30" />,
            label: t("people.empty"),
            action: <ArrowLink href={`/admin/companies/${companyId}/directory/invites`}>{t("people.invite")}</ArrowLink>,
          }}
          footer={{
            mode: "paged",
            page: 1,
            totalPages: 1,
            totalCount: everyone.length,
            pageSize: Math.max(everyone.length, 1),
            isLoading: engagement === undefined,
            onPageChange: () => {},
            labels: {
              empty: t("people.empty"),
              showing: (_start, _end, total) => t("people.showing", { count: total }),
            },
          }}
          columns={[
            {
              key: "person",
              header: t("people.columnPerson"),
              // One line a row (AGENTS.md, the table rule): the email has its own column rather than a line under the name.
              cell: (person) => (
                <span className="whitespace-nowrap text-[13px] font-medium text-foreground">
                  {person.name}
                  {person.isAdmin ? <span className="ml-2 text-[12px] font-normal text-muted">{t("people.admin")}</span> : null}
                </span>
              ),
            },
            {
              key: "email",
              header: t("people.columnEmail"),
              cell: (person) => <span className="text-[13px] text-secondary">{person.email}</span>,
            },
            {
              key: "lastSeen",
              header: t("people.columnLastSeen"),
              /* Least recently seen sorts to the top, so the people worth a call
                 are the first thing read. */
              cell: (person) => {
                const lastSeen = describeLastSeen(person.lastSeenAt);
                return (
                  <span className={cn("text-[13px]", lastSeen.stale ? "text-warning" : "text-secondary")}>
                    {t(lastSeen.key, lastSeen.params)}
                  </span>
                );
              },
            },
            {
              key: "signIns",
              header: t("people.columnSignIns"),
              cell: (person) => <span className="text-[13px] text-secondary">{person.signIns}</span>,
            },
            {
              key: "questions",
              header: t("people.columnQuestions"),
              cell: (person) => <span className="text-[13px] text-secondary">{person.questions}</span>,
            },
            {
              key: "agentRuns",
              header: t("people.columnAgentRuns"),
              cell: (person) => <span className="text-[13px] text-secondary">{person.agentRuns}</span>,
            },
          ]}
        />
      </DashboardPart>

      {/* Only when somebody has been invited and has not arrived. A permanent
          panel of invitation counts is a wall of zeros on a settled account. */}
      {invitations && invitations.pending > 0 ? (
        // One row that opens the invitations, in a thin line (docs/design-system/components/CompactList).
        <CompactList
          framed
          rows={[{ key: "invites" }]}
          rowKey={(row) => row.key}
          empty={null}
          rowLink={{ href: () => `/admin/companies/${companyId}/directory/invites`, label: () => t("invites.cta") }}
          columns={[
            {
              key: "what",
              cell: () => (
                <span className="flex items-start gap-3">
                  <MailPlus className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-[13px] font-medium text-foreground">{t("invites.title", { count: invitations.pending })}</span>
                    <span className="text-[12px] text-secondary">{t("invites.sub", { platformName })}</span>
                  </span>
                </span>
              ),
            },
            { key: "cta", align: "right", className: "whitespace-nowrap text-[13px] text-secondary", cell: () => t("invites.cta") },
          ]}
        />
      ) : null}

      {/* Kept deliberately. A screen that measures people has to say who it
          cannot see, or the numbers get read as the whole truth. */}
      {engagement ? (
        <Notice>
          <span className="flex flex-col gap-1.5">
            <span className="font-medium">{t("notCovered.title")}</span>
            <ul className="flex list-disc flex-col gap-1 pl-4 text-[12px] text-secondary">
              <li>{t("notCovered.item1")}</li>
              <li>{t("notCovered.item2")}</li>
              <li>{t("notCovered.item3")}</li>
            </ul>
          </span>
        </Notice>
      ) : null}
    </div>
  );
}
