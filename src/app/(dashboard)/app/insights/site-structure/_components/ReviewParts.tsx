"use client";

import { useState, type ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import type { PageFacts, SectionFacts, StructureFacts } from "@/convex/utils/structureReview";
import type { PageWords } from "@/convex/utils/structureReviewWords";
import type { ChartWords, Say } from "./ReviewCharts";

/**
 * The site structure review's parts on screen, drawn and approved on the canvas first (version 8): each section folds to
 * one line with its main point (`SettingsCard`'s fold, as What Hakken sees folds), and the long lists are tables whose
 * rows open beneath (`DataTable`'s `rowDetail`). Only the kit's own parts.
 */

export type Words = ChartWords;

const mono = (value: ReactNode) => <span className="font-mono text-[12px]">{value}</span>;
const cut = (text: string, size = "text-[13px] text-foreground") => <span className={`block truncate ${size}`} title={text}>{text}</span>;
const head = (words: string, hover: string) => <span title={hover}>{words}</span>;

/** How the screen writes numbers, positions, days and money, in the reader's language: English is British, "20 November 2025". */
export function sayFor(language: string, currency: string | null): Say {
  const locale = language === "en" ? "en-GB" : language;
  const count = new Intl.NumberFormat(locale);
  const one = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  let money: Intl.NumberFormat;
  try {
    money = new Intl.NumberFormat(locale, { style: "currency", currency: currency ?? "GBP", maximumFractionDigits: 0 });
  } catch {
    money = count;
  }
  return {
    n: (value) => count.format(Math.round(value)),
    position: (value) => (value === null ? "–" : one.format(value)),
    day: (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }),
    money: (hundredths) => money.format(Math.round(hundredths / 100)),
  };
}

/**
 * A section closed to one line: its name, its main point and the arrow. Open, its words are in the card and its charts
 * and tables follow beneath.
 */
export function Fold({ id, title, summary, open, onToggle, words, children }: {
  id: string; title: string; summary: string; open: boolean; onToggle: () => void; words: ReactNode; children?: ReactNode;
}) {
  return (
    <div id={id} className="flex scroll-mt-4 flex-col gap-6">
      <SettingsCard title={title} fold={{ open, onToggle, summary }}>
        <div className="flex flex-col gap-3">{words}</div>
      </SettingsCard>
      {open ? children : null}
    </div>
  );
}

/** Which sections are open: none at first, and a link to one opens it. */
export function useFolds() {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) => setOpen((was) => {
    const next = new Set(was);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const reveal = (id: string) => setOpen((was) => new Set([...was, id]));
  return { isOpen: (id: string) => open.has(id), toggle, reveal };
}

/** A section's words, each paragraph as written. */
export function Paragraphs({ lines }: { lines: readonly string[] }) {
  return <>{lines.map((line) => <p key={line} className="max-w-3xl text-[13px] leading-relaxed text-foreground">{line}</p>)}</>;
}

/** A Classification's four figures: its share of the clicks, its position, the keywords its pages share and its pages reviewed. */
export function SectionFigures({ section, facts, t, say }: { section: SectionFacts; facts: StructureFacts; t: Words; say: Say }) {
  const dates = { from: say.day(facts.span.from), to: say.day(facts.span.to) };
  return (
    <FigureRow>
      <Figure label={t("section.clicks")} value={section.share < 1 ? t("section.shareUnder") : t("section.share", { share: Math.round(section.share) })} detail={t("section.shareHover", dates)} arrow={false} />
      <Figure label={t("section.position")} value={say.position(section.position)} detail={t("section.positionHover")} arrow={false} />
      <Figure label={t("section.shared")} value={say.n(section.shared)} detail={t("section.sharedHover")} arrow={false} />
      <Figure label={t("section.reviewed")} value={say.n(section.reviewed.length)} detail={t("section.reviewedHover")} arrow={false} />
    </FigureRow>
  );
}

export const LABEL_TONE = { KEEP: "success", CHANGE: "warning", MERGE: "info" } as const;

/** What opens under a page's row: its link, the figures not in the row, its top keyword, what we found and what to do. */
export function PageDetail({ page, words, host, facts, t, say }: { page: PageFacts; words: PageWords | undefined; host: string; facts: StructureFacts; t: Words; say: Say }) {
  const link = `https://${host.replace(/^https?:\/\//, "")}${page.path}`;
  const figures: Array<[string, string, string]> = [[t("pages.impressions"), say.n(page.impressions), t("pages.clicksHover", { from: say.day(facts.span.from), to: say.day(facts.span.to) })]];
  if (facts.recent && page.recent !== null) figures.push([t("pages.recent"), say.n(page.recent), t("pages.recentHover", { from: say.day(facts.recent.from), to: say.day(facts.recent.to) })]);
  if (facts.before && page.before !== null) figures.push([t("pages.before"), say.n(page.before), t("pages.beforeHover", { from: say.day(facts.before.from), to: say.day(facts.before.to) })]);
  if (facts.analytics) figures.push([t("pages.visits"), say.n(page.visits), t("pages.visitsHover", { from: say.day(facts.analytics.from), to: say.day(facts.analytics.to) })]);
  return (
    <div className="flex flex-col gap-2 pt-1">
      <a href={link} target="_blank" rel="noreferrer" title={link} className="flex items-center gap-1.5 font-mono text-[11px] text-muted hover:text-foreground">
        <span className="truncate">{link}</span><ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
      </a>
      <p className="flex flex-wrap gap-x-5 gap-y-1">
        {figures.map(([label, value, hover]) => (
          <span key={label} title={hover} className="whitespace-nowrap text-[12px] text-muted">{label} <span className="font-mono text-foreground">{value}</span></span>
        ))}
      </p>
      {page.keyword ? (
        <p className="text-[12px] text-secondary">
          {t("pages.topKeyword")} <span className="text-foreground">“{page.keyword}”</span>
          {page.searches !== null ? `, ${t("pages.searchesAMonth", { searches: say.n(page.searches) })}` : ""}
        </p>
      ) : null}
      {words ? (
        <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
          <span className="whitespace-nowrap pt-0.5 text-[12px] text-muted">{t("pages.found")}</span>
          <p className="max-w-3xl text-[13px] leading-relaxed text-foreground">{words.found}</p>
          <span className="whitespace-nowrap pt-0.5 text-[12px] text-muted">{t("pages.do")}</span>
          <ol className="flex max-w-3xl flex-col gap-1">
            {words.do.map((line, at) => (
              <li key={line} className="flex gap-2 text-[13px] leading-relaxed text-foreground"><span className="w-4 shrink-0 font-mono text-brand">{at + 1}</span><span>{line}</span></li>
            ))}
          </ol>
        </div>
      ) : null}
    </div>
  );
}

export { cut, head, mono };
