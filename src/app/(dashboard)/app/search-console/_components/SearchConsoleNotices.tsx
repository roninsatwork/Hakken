"use client";

import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useTranslations } from "next-intl";
import { ListChecks, Plug } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { Button } from "@/src/ui/components/screens/Button";
import { Notice } from "@/src/ui/components/screens/Notice";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { formatDate } from "@/src/lib/dates";
import { formatDay, formatNumber } from "../../sites/_components/siteFormat";
import { SiteViewSwitch } from "../../sites/_components/SiteViewSwitch";
import { countryName } from "./countries";
import { readerLanguage } from "./searchConsoleFormat";
import { RESULT_KINDS, useResultKind, useSearchConsoleHref, useSearchConsoleRange, useSearchConsoleStatus } from "./useSearchConsole";
import { SearchConsoleCatchUp } from "./SearchConsoleCatchUp";

export type SearchConsoleStatus = NonNullable<FunctionReturnType<typeof api.searchConsoleConnect.searchConsoleStatus>>;

/**
 * Start connecting: the server mints the sign-in's single-use state and hands
 * back the one link to follow, to Google's own sign-in and back to the
 * site's Connection page. A new screen, never a pop-up.
 */
export function useBeginConnect(siteId: Id<"companyWebsites">): { start: () => Promise<void>; busy: boolean } {
  const t = useTranslations("searchConsole.connect");
  const begin = useMutation(api.searchConsoleConnect.beginSearchConsoleConnect);
  const { run, isBusy } = useAdminAction({ scope: "search-console-connect" });
  return {
    busy: isBusy(),
    start: async () => {
      const outcome = await run(() => begin({ siteId }), { fallbackMessage: t("failed") });
      if (outcome.ok) window.location.assign(outcome.data.authorizeUrl);
    },
  };
}

/** Whether the site has figures to show: connected once, whatever it is now. */
export function hasFigures(status: SearchConsoleStatus): boolean {
  const connection = status.connection;
  return Boolean(connection?.newestDay) && connection?.status !== "CHOOSING";
}

const PANEL = "flex gap-5 border border-line p-6";

/**
 * A site with nothing from Search Console yet: what connecting brings, and
 * the way to connect for an admin, or who can for anyone else. The Google app
 * not set up yet says that instead, since nobody here can connect until it is.
 */
export function ConnectCard({ status, siteId }: { status: SearchConsoleStatus; siteId: Id<"companyWebsites"> }) {
  const t = useTranslations("searchConsole.connect");
  const { start, busy } = useBeginConnect(siteId);
  if (!status.configured) {
    return (
      <div className={PANEL}>
        <Plug className="h-6 w-6 shrink-0 text-muted" aria-hidden="true" />
        <div className="flex max-w-2xl flex-col gap-1.5">
          <h2 className="text-[15px] font-medium text-foreground">{t("notSetUpTitle")}</h2>
          <p className="text-[13px] text-secondary">{t("notSetUpBody")}</p>
        </div>
      </div>
    );
  }
  return (
    <div className={PANEL}>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center bg-brand/15">
        <Plug className="h-5 w-5 text-brand" aria-hidden="true" />
      </span>
      <div className="flex max-w-2xl flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <h2 className="text-[15px] font-medium text-foreground">{t("title")}</h2>
          <p className="text-[13px] text-secondary">{t("body", { host: status.host })}</p>
        </div>
        {status.canManage ? (
          <div className="flex flex-col items-start gap-2">
            <Button variant="brand" disabled={busy} onClick={() => void start()}>{t("button")}</Button>
            <p className="text-[12px] text-muted">{t("hint", { host: status.host })}</p>
          </div>
        ) : (
          <p className="border border-border-dim px-3 py-2 text-[12.5px] text-secondary">{t("askAdmin")}</p>
        )}
      </div>
    </div>
  );
}

/**
 * Why nothing new is coming in, over figures that are still shown: Google
 * took the access back, the account lost the property, or it was
 * disconnected. An admin can connect again from here.
 */
export function ConnectionBanner({ status, siteId }: { status: SearchConsoleStatus; siteId: Id<"companyWebsites"> }) {
  const t = useTranslations("searchConsole.connection");
  const { start, busy } = useBeginConnect(siteId);
  const connection = status.connection;
  if (!connection || (connection.status !== "NEEDS_RECONNECT" && connection.status !== "DISCONNECTED")) return null;
  const account = connection.googleAccount ?? t("someone");
  const title = connection.status === "DISCONNECTED"
    ? t("disconnectedOn", { day: connection.disconnectedAt ? formatDate(connection.disconnectedAt) : "–" })
    : connection.problem
      ? t(`problem.${connection.problem}`, { account, property: connection.property ?? "" })
      : t("problem.REVOKED", { account, property: connection.property ?? "" });
  return (
    <Notice
      tone="warning"
      action={status.canManage && status.configured ? (
        <Button variant="brand" disabled={busy} onClick={() => void start()}>{t("reconnect")}</Button>
      ) : null}
    >
      <span className="block font-medium text-foreground">{title}</span>
      <span className="block">{connection.newestDay ? t("keptTo", { day: formatDay(connection.newestDay) }) : t("keptNone")}</span>
    </Notice>
  );
}

/** Days the dates may begin before the first day held without a word: a week, so a new website's first days say nothing. */
const PART_HELD_GRACE_DAYS = 7;

/** Whether the notice over the page says where the website's figures begin: the dates begin over a week before it. */
export function partHeldSaid(from: string, firstHeld: string): boolean {
  return firstHeld > new Date(Date.parse(`${from}T00:00:00Z`) + PART_HELD_GRACE_DAYS * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Dates that begin well before the first day Google holds for the website say so, on every screen (fix 5, 21 November
 * 2026): More Handles' Last 12 months counted 211 days, as Google holds nothing for it from August 2025 to April 2026.
 */
function PartHeldNotice({ siteId, newestDay }: { siteId: Id<"companyWebsites">; newestDay: string | null }) {
  const t = useTranslations("searchConsole.connection");
  const range = useSearchConsoleRange(newestDay);
  const held = useQuery(api.searchConsoleSpans.searchConsoleFirstDayHeld, newestDay && !range.waiting && range.days > 0 ? { siteId, from: range.from, to: range.to } : "skip");
  if (!held || !partHeldSaid(range.from, held.day)) return null;
  return <Notice tone="info">{t("partHeld", { day: formatDay(held.day), days: formatNumber(held.days) })}</Notice>;
}

/**
 * What a page shows until the site has figures: the way to connect, or, with
 * a sign-in back from Google and several properties to choose from, the way
 * to the Connection page to choose one. A site connected with nothing
 * collected says so: collecting waits for the Search Console agent
 * (search-console-plan.md §12), so connecting again would change nothing.
 */
export function SearchConsoleGate({ status, siteId, children }: {
  status: SearchConsoleStatus;
  siteId: Id<"companyWebsites">;
  children: React.ReactNode;
}) {
  const t = useTranslations("searchConsole.connection");
  const hrefFor = useSearchConsoleHref(siteId);
  if (hasFigures(status)) {
    // A long period's searches past what one job can hold, the ones shown least left out (`MOST_PAIRS_HELD`): said on
    // every screen while it is so, never in silence (2026-11-18).
    const letGo = status.connection?.searchesLetGo;
    return (
      <>
        <SearchConsoleCatchUp siteId={siteId} newestDay={status.connection?.newestDay} />
        {letGo ? <Notice tone="warning">{t("searchesLetGo", { count: formatNumber(letGo) })}</Notice> : null}
        <PartHeldNotice siteId={siteId} newestDay={status.connection?.newestDay ?? null} />
        {children}
      </>
    );
  }
  if (status.connection?.status === "CHOOSING") {
    return (
      <div className={PANEL}>
        <ListChecks className="h-6 w-6 shrink-0 text-brand" aria-hidden="true" />
        <div className="flex max-w-2xl flex-col items-start gap-3">
          <div className="flex flex-col gap-1.5">
            <h2 className="text-[15px] font-medium text-foreground">{t("chooseTitle")}</h2>
            <p className="text-[13px] text-secondary">
              {t("chooseDescription", { account: status.connection.googleAccount ?? t("someone"), host: status.host })}
            </p>
          </div>
          <Link href={hrefFor("connection")} className="text-[13px] font-medium text-info hover:underline">{t("chooseTitle")} →</Link>
        </div>
      </div>
    );
  }
  if (status.connection?.status === "CONNECTED") {
    // Its first collection starts on connecting (search-console-first-collection-plan.md, SF1): coming in now, or
    // with the Collector agent's next run when the agent is off.
    const collecting = status.connection.collectingNow;
    return (
      <div className={PANEL}>
        <Plug className="h-6 w-6 shrink-0 text-muted" aria-hidden="true" />
        <div className="flex max-w-2xl flex-col items-start gap-3">
          <div className="flex flex-col gap-1.5">
            <h2 className="text-[15px] font-medium text-foreground">{t(collecting ? "collectingTitle" : "nothingCollectedTitle")}</h2>
            <p className="text-[13px] text-secondary">{t(collecting ? "collectingBody" : "nothingCollectedBody", { host: status.host })}</p>
          </div>
          <Link href={hrefFor("connection")} className="text-[13px] font-medium text-info hover:underline">{t("title")} →</Link>
        </div>
      </div>
    );
  }
  return <ConnectCard status={status} siteId={siteId} />;
}

/**
 * The kind of result every page of the site shows: web, and video, news,
 * Discover or Google News only where Google has figures for them
 * (search-console-home-countries-plan.md, decision 3). With web alone there
 * is nothing to switch, and no switch.
 */
export function ResultKindSwitch() {
  const t = useTranslations("searchConsole.kinds");
  const [kind, setKind] = useResultKind();
  const held = useSearchConsoleStatus()?.kinds ?? [];
  const kinds = RESULT_KINDS.filter((value) => value === "web" || value === kind || held.includes(value));
  if (kinds.length < 2) return null;
  return (
    <SiteViewSwitch
      label={t("label")}
      options={kinds.map((value) => ({ value, label: t(value) }))}
      value={kind}
      onChange={setKind}
    />
  );
}

/** A kind of result with nothing in the dates chosen. */
export function NothingOfKind({ from, to }: { from: string; to: string }) {
  const t = useTranslations("searchConsole");
  const [kind] = useResultKind();
  const name = t(`kinds.${kind}`);
  return <HakkenEmptyState title={t("noKind.title", { kind: name })} description={t("noKind.body", { kind: name, from: formatDay(from), to: formatDay(to) })} />;
}

/** Why Google could not answer a question asked while a screen is open. */
/** Why a live ask has no answer: Google's three, and `FAILED` — our own server failing, never worded as Google's. */
export type LiveProblemKind = "NOT_CONNECTED" | "GOOGLE_REFUSED" | "GOOGLE_BUSY" | "FAILED";

/** Whether asking again may help: Google busy, or our own server failing. */
export function canRetry(problem: LiveProblemKind | null | undefined): boolean {
  return problem === "GOOGLE_BUSY" || problem === "FAILED";
}

/** The words for why Google could not answer, as the record screens and the lists say it. */
export function liveProblemKey(problem: LiveProblemKind): "record.notConnected" | "record.busy" | "record.refused" | "record.failed" {
  if (problem === "FAILED") return "record.failed";
  return problem === "NOT_CONNECTED" ? "record.notConnected" : problem === "GOOGLE_BUSY" ? "record.busy" : "record.refused";
}

/**
 * In place of figures or a chart asked of Google — a country the website
 * does not keep ready (search-console-plan.md §16) — when Google could not
 * answer: why, and, when it was only busy, the way to ask again.
 */
export function LiveProblem({ problem, retry }: { problem: LiveProblemKind; retry: () => void }) {
  const t = useTranslations("searchConsole");
  return (
    <Notice tone="warning" action={canRetry(problem) ? <Button variant="quiet" onClick={retry}>{t("record.tryAgain")}</Button> : null}>
      {t(liveProblemKey(problem))}
    </Notice>
  );
}

/**
 * In place of what a page cannot show for a country the website does not
 * keep ready (§16): New and lost's register and the weekly charts are built
 * collection by collection, so Google cannot be asked for them. The country
 * is added on the Market page in admin.
 */
export function CountryNotReady({ country }: { country: string }) {
  const t = useTranslations("searchConsole.country");
  return <Notice>{t("notReady", { country: countryName(country, readerLanguage()) ?? country.toUpperCase() })}</Notice>;
}
