"use client";

import { type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";
import { AgainstBars, type AgainstRow } from "@/src/ui/components/screens/AgainstBars";
import { ENGINE_SCREEN_ORDER } from "@/src/ui/components/seo/engineLabel";
import { ChartCard } from "@/src/ui/components/screens/ChartCard";
import { SectionLabel } from "@/src/ui/components/screens/SectionLabel";
import { formatNumber, toCsv } from "../../../sites/_components/siteFormat";
import { share } from "./PagesWords";

/**
 * The parts of a page's own page under its chart (insights-pages-plan-2026-12-15.md; the approved drawing, board
 * Page): one for each section switched on, each under the section's name. Microsoft Clarity's places visitors get
 * stuck. Generative Search's AI answers that cited the page, a table, are on the page itself beside the keywords. Google Analytics' part is its own page screen's chart, and
 * Search Console's keywords, the page's one table, are on the page itself. Each is given what `pageDetail` answered
 * and reads nothing else.
 */

type Detail = NonNullable<FunctionReturnType<typeof api.insightsPages.pageDetail>>;

/** One section's part of the page: its name over its charts. A figure box above jumps to it by its `id`. */
export function PagePart({ name, id, children }: { name: string; id?: string; children: ReactNode }) {
  return (
    <section id={id} className="flex scroll-mt-6 flex-col gap-3">
      <SectionLabel>{name}</SectionLabel>
      {children}
    </section>
  );
}

/** Where visitors get stuck, each kind's share of the page's visits against the whole website's. */
export function StuckCard({ detail, host, file, dates }: { detail: Detail; host: string; file: string; dates: string }) {
  const t = useTranslations("insights.pages.page.stuck");
  const tc = useTranslations("clarity.common");
  const visits = detail.figures.clarityVisits;
  // Each bar as Clarity's own page screen words it (`beside` there): the count in the page's visits, and no move set
  // beside the whole website's share, which showed a 100% fall for a page with none.
  const inVisits = (count: number, of: number | null) => (count === 0 ? tc("none") : tc("inVisits", { count: formatNumber(count), visits: formatNumber(of) }));
  const rows: AgainstRow[] = detail.stuck.flatMap((row) => {
    if (row.share === null) return [];
    return [{
      key: row.kind,
      label: t(row.kind),
      now: row.share,
      usual: row.siteShare,
      nowWord: inVisits(row.count, visits),
      usualWord: t("siteShare", { share: share(row.siteShare) }),
      readout: [
        { value: inVisits(row.count, visits), label: t("thisPage") },
        { value: share(row.siteShare), label: t("wholeWebsite") },
      ],
    }];
  });
  return (
    <ChartCard
      title={t("title")}
      hint={t("hint", { dates })}
      exportName={`${host}-${file}-clarity`}
      csv={() => toCsv([t("title"), t("thisPage"), t("wholeWebsite")], rows.map((row) => [row.label, row.now, row.usual]))}
      enoughData={rows.length > 0}
      emptyText={t("none")}
    >
      <AgainstBars nowKey={t("thisPage")} usualKey={t("wholeWebsite")} rows={rows} namesLeft />
    </ChartCard>
  );
}

/** The engines given, in the order the screens draw the assistants (`ENGINE_SCREEN_ORDER`). */
export const inAssistantOrder = (engines: readonly string[]) =>
  [...engines].sort((one, other) => order(one) - order(other));
const order = (engine: string) => {
  const at = ENGINE_SCREEN_ORDER.indexOf(engine);
  return at < 0 ? ENGINE_SCREEN_ORDER.length : at;
};
