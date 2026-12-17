"use client";

import { useTranslations } from "next-intl";
import { Change } from "@/src/ui/components/screens/Change";
import { NoFigure } from "@/src/ui/components/screens/NoFigure";
import { formatNumber } from "../../sites/_components/siteFormat";
import { formatPercent, pathOf } from "./analyticsFormat";
import { MOVE_VIEWS } from "@/convex/utils/pageMoves";
import { PageLinkCell } from "../../sites/_components/SiteCells";
import { usePageHref } from "./useAnalytics";
import { NOT_SET } from "@/convex/utils/landingFlow";

/**
 * The cells every Google Analytics table shares (§5, §11): figures in
 * JetBrains Mono, right-aligned; a conversion rate under its count as
 * "1.0% of visits", greyed from fewer than 100 visits with the reason on
 * hover (GA22); a change as an arrow and its percentage, never colour alone.
 */

export function FigureCell({ value, quiet = false }: { value: number | null; quiet?: boolean }) {
  if (value === null) return <NoFigure />;
  return <span className={`font-mono text-[12px] ${quiet ? "text-secondary" : "text-foreground"}`}>{formatNumber(value)}</span>;
}

export function TextFigure({ text, quiet = true }: { text: string; quiet?: boolean }) {
  if (text === "–") return <NoFigure />;
  return <span className={`font-mono text-[12px] ${quiet ? "text-secondary" : "text-foreground"}`}>{text}</span>;
}

/**
 * A row's conversions with their rate: under the count ("1.0% of visits"), or
 * on Landing pages beside it on the row's one line ("4 · 2.8%", §15).
 */
export function ConversionsCell({ conversions, rate, fewVisits, oneLine = false }: { conversions: number; rate: number | null; fewVisits: boolean; oneLine?: boolean }) {
  const t = useTranslations("googleAnalytics.table");
  if (oneLine) {
    return (
      <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
        <span className="font-mono text-[12px] text-foreground">{formatNumber(conversions)}</span>
        {rate !== null ? (
          <span className={`font-mono text-[12px] ${fewVisits ? "text-muted" : "text-secondary"}`} title={fewVisits ? t("fewVisits") : undefined}>
            · {formatPercent(rate)}
          </span>
        ) : null}
      </span>
    );
  }
  // One line a row (Anthony, 17 December 2026: "we have a rule one line per row"): the count, then its rate, "12 · 3.4%",
  // its words on hover.
  return (
    <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap" title={rate !== null ? t("ofVisits", { rate: formatPercent(rate) }) : undefined}>
      <span className="font-mono text-[12px] text-foreground">{formatNumber(conversions)}</span>
      {rate !== null ? (
        <span className={`font-mono text-[12px] ${fewVisits ? "text-muted" : "text-secondary"}`}>· {formatPercent(rate)}</span>
      ) : null}
    </span>
  );
}

/**
 * A count with its share of the row's visits on one line, as Landing pages' funnel draws it
 * (landing-pages-flow-plan.md LF4): the visits that left with the kit's down arrow, "46 · 28.9%", and those that went on, "113 · 71.1%".
 * The share greyed from fewer than 100 visits, as every rate here is; nothing kept yet, a dash.
 */
export function ShareCell({ count, visits, fewVisits, left = false }: { count: number | null | undefined; visits: number; fewVisits: boolean; left?: boolean }) {
  const t = useTranslations("googleAnalytics.table");
  if (count == null) return <NoFigure />;
  return (
    <span className="inline-flex items-baseline justify-end gap-1.5 whitespace-nowrap">
      {left && count > 0
        // The visits that left, as every fall here is drawn: the kit's arrow, down.
        ? <Change by={-count} arrow="down" format={formatNumber} />
        : <span className="font-mono text-[12px] text-foreground">{formatNumber(count)}</span>}
      {visits > 0 ? (
        <span className={`font-mono text-[12px] ${fewVisits ? "text-muted" : "text-secondary"}`} title={fewVisits ? t("fewVisits") : undefined}>
          · {formatPercent(count / visits)}
        </span>
      ) : null}
    </span>
  );
}

/**
 * The page most of a row's visits opened next, by its address, and its share of them: "/ai-agency/ · 34%". By its address
 * since 16 December 2026, as every screen names a page; it was a name in words ("Basket") until then. A link to that
 * page's own screen since the same day: it was grey words that opened nothing.
 */
export function NextPageCell({ next }: { next: { key?: string; page: string; share: number } | null | undefined }) {
  const pageHref = usePageHref();
  if (!next) return <NoFigure />;
  const path = pathOf(next.page);
  return (
    <span className="flex min-w-0 items-baseline gap-1.5 text-[12px]">
      <span className="min-w-0">
        {next.page === NOT_SET
          // A page Google didn't name has no screen to open: said in grey, as blue is for a link.
          ? <span className="block truncate text-secondary" title={path}>{path}</span>
          : <PageLinkCell href={pageHref(next.key ?? next.page)} page={path} />}
      </span>
      <span className="shrink-0 font-mono text-secondary">· {Math.round(next.share * 100)}%</span>
    </span>
  );
}

/**
 * A rate as "per 100 visits": whole from 10 up, to one decimal under it. It counts times, not visits, so a page people
 * pass through more than once a visit can go over 100 ("302 per 100 visits"), which still makes sense said this way.
 */
export function formatPer100(rate: number): string {
  const per100 = rate * 100;
  return per100 >= 10 ? formatNumber(Math.round(per100)) : per100.toFixed(1);
}

/**
 * The conversions made on a page (All pages), never their money: the count, with the rate under it, greyed from fewer
 * than 100 visits with the reason on hover. A page with none is quiet and says nothing under it.
 */
export function ConversionsHereCell({ conversions, rate, fewVisits }: { conversions: number; rate: number | null; fewVisits: boolean }) {
  const t = useTranslations("googleAnalytics.table");
  // One line a row: the count, its rate per 100 visits on hover.
  const hover = conversions > 0 && rate !== null
    ? [t.markup("per100Visits", { rate: formatPer100(rate), figure: (chunks) => chunks }), fewVisits ? t("fewVisits") : null].filter(Boolean).join(" ")
    : undefined;
  return (
    <span title={hover} className={`whitespace-nowrap font-mono text-[12px] ${conversions > 0 ? "text-foreground" : "text-muted"}`}>{formatNumber(conversions)}</span>
  );
}

/**
 * How many more or fewer than the dates before, with the percentage under it (docs/plans/active/campaigns-new-page-plan-2026-11-05.md):
 * a table that shows both figures doesn't need telling the move twice on two lines of its own. New, where there was nothing before.
 */
export function UpOrDownCell({ now, before }: { now: number; before: number | null }) {
  if (before === null) return <NoFigure />;
  if (before === 0) return <Change by={now} isNew={now > 0} />;
  // The move alone, one line, its percentage on hover (Anthony, 17 November 2026: "remove the %").
  return (
    <span className="inline-flex whitespace-nowrap" title={now !== before ? formatPercent(Math.abs(now - before) / before) : undefined}>
      <Change by={now - before} format={formatNumber} />
    </span>
  );
}

export function ChangeCell({ change }: { change: number | null }) {
  return <Change by={change === null ? null : Math.round(change * 1000) / 10} format={(value) => `${value.toFixed(1)}%`} />;
}

/** A conversion rate on its own (All pages, all-pages-rethink-plan.md AP4): greyed from fewer than 100 visits, with the reason on hover (GA22). */
export function RateCell({ rate, fewVisits }: { rate: number | null; fewVisits: boolean }) {
  const t = useTranslations("googleAnalytics.table");
  if (rate === null) return <NoFigure />;
  return <span className={`font-mono text-[12px] ${fewVisits ? "text-muted" : "text-secondary"}`} title={fewVisits ? t("fewVisits") : undefined}>{formatPercent(rate)}</span>;
}

/**
 * A page's views against the span before, as a count (AP4): "New" with none
 * before, "The same" within a gain or drop's few views, a dash with none
 * either way, a fall to none whatever its size, and the share it moved by on
 * hover.
 */
export function ViewsChangeCell({ views, before }: { views: number; before: number | null }) {
  const t = useTranslations("googleAnalytics.table");
  if (before === null || (views === 0 && before === 0)) return <NoFigure />;
  if (before === 0) return <Change by={null} isNew />;
  const by = views - before;
  // A page nobody viewed shows all it fell by, however few: never "The same".
  if (views > 0 && Math.abs(by) < MOVE_VIEWS) return <Change by={0} same />;
  const words = t(by > 0 ? "viewsUp" : "viewsDown", { rate: formatPercent(Math.abs(by) / before), before: formatNumber(before) });
  return <span title={words}><Change by={by} /></span>;
}

/** The conversions made on a page against the span before, as a count (AP4): a dash when none moved. */
export function ConversionsChangeCell({ conversions, before }: { conversions: number; before: number | null }) {
  return <Change by={before === null ? null : conversions - before} />;
}

/**
 * A page as a link to its own screen (GA22), as every screen names a page since 16 December 2026 (`PageLinkCell`;
 * Anthony: "all screens in the app to this standard"): its address on one line, small and blue, cut with "…", and its
 * title (GA27), when known, over the whole address on hover only. The title sat on a line above the address until then.
 */
export function PageLink({ address, href, title, kind }: {
  address: string;
  href: string | null;
  /** Words after the address: a channel's landing page's classification ("/ai-agency/ · Service", ga-channel-pages-plan.md CH7). */
  kind?: string;
  /** The page's title (GA27): said on hover, over the address. */
  title?: string;
}) {
  const path = pathOf(address);
  const hover = title ? `${title}\n${path}` : path;
  // A page with no screen of its own is said in grey: blue is for a link.
  const name = href
    ? <PageLinkCell href={href} page={path} title={title} />
    : <span className="block truncate text-[12px] text-secondary" title={hover}>{path}</span>;
  if (!kind) return name;
  return (
    <span className="flex min-w-0 items-baseline gap-1">
      <span className="min-w-0">{name}</span>
      <span className="shrink-0 text-[12px] text-muted">· {kind}</span>
    </span>
  );
}
