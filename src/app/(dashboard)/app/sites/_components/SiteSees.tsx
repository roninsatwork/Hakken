"use client";

import type { SeesSection } from "@/convex/utils/sees/screens";
import { useTranslations } from "next-intl";
import { HakkenSees, type HakkenSeesStep } from "@/src/ui/components/screens/HakkenSees";
import { useEngineLabel } from "@/src/ui/components/seo/engineLabel";
import { seenAdvice, type Seen, type SeenPhrase, type SeenTarget } from "@/convex/utils/hakkenSees";
import { formatNumber } from "./siteFormat";
import { siteRecordOf, useSiteListHref, useSiteRecordHref } from "./siteRecordLinks";
import { useSiteId } from "./useSite";
import { useNoteAdvice } from "../../_components/useNoteAdvice";

/**
 * Where a box's step leads, as an address with the way back: a record or a
 * page of this site, or a page by its own address — one of Hakken's ("/app/…")
 * opened in place, one elsewhere in a new tab. Also for a screen whose rows
 * open the same places as its box (Your assets).
 */
export function useSeenHref() {
  const siteId = useSiteId();
  const recordHref = useSiteRecordHref(siteId);
  const listHref = useSiteListHref(siteId);
  return (to: SeenTarget): { href: string; external?: boolean } => {
    if (to.url) return to.url.startsWith("/") ? { href: to.url } : { href: to.url, external: true };
    if (to.record && to.key !== undefined) {
      const record = siteRecordOf(to.record, to.key);
      if (record) return { href: recordHref(record) };
    }
    return { href: listHref(to.segment ?? "", to.filters ?? {}) };
  };
}

/**
 * A box's sentences in the reader's words: each code looked up in `namespace`
 * (`sites.seen` for a website's screens, `keywordResearch.seen` for Keyword
 * research's), its `a`, `b` and `c` formatted — a small figure such as a
 * rating keeps its one decimal, as Local shows it, a larger one is whole — `count`, `countB` and `countC` for plurals of
 * each, names as written, an engine by its name.
 */
export function useSeenWords(namespace: "sites.seen" | "keywordResearch.seen", screen: string) {
  const t = useTranslations(namespace);
  const engineLabel = useEngineLabel();
  const coded = t as unknown as (key: string, values: Record<string, string | number>) => string;
  const number = (value = 0) => (Number.isInteger(value) || Math.abs(value) >= 10 ? formatNumber(value) : value.toFixed(1));
  return {
    words: (phrase: SeenPhrase) => coded(`${screen}.${phrase.code}`, {
      a: number(phrase.a),
      b: number(phrase.b),
      c: number(phrase.c),
      count: phrase.a ?? 0,
      countB: phrase.b ?? 0,
      countC: phrase.c ?? 0,
      text: phrase.text ?? "",
      more: phrase.more ?? "",
      period: phrase.period ?? "other",
      engine: phrase.engine ? engineLabel(phrase.engine) : "",
    }),
    linkWords: (link: string) => coded(`links.${link}`, {}),
  };
}

/**
 * A Visibility screen's What Hakken sees box (discovery-detail-and-hakken-sees-
 * plan.md §6): the codes its query worked out, in this screen's words
 * (`sites.seen.<screen>`), each step's link (`sites.seen.links`) leading to a
 * record or a page of this site with the way back to here. Nothing while the
 * query is loading, so the page's title never jumps.
 */
export function SiteSees({ screen, seen, data, eye, links, section = "visibility" }: {
  screen: string;
  /** The section the page is in, for the eye's key: Visibility's, or Generative Search's for its Mentions (generative-search-mentions-plan-2026-11-24.md, G6). */
  section?: SeesSection;
  seen: Seen | null | undefined;
  /** The page's own figures, for the eye's findings, writer and chat (sees-every-page-plan-2026-10-31.md). */
  data?: unknown;
  /**
   * The eye's key for the page, where it is not the box's words' (`screen`): Keywords' New and lost speaks in Wins and
   * losses' words, yet is a page of its own with its own rules (ask-hakken-every-chart-page-plan-2026-11-03.md,
   * section 10: "Keywords' new and lost shares its key with Google's moves").
   */
  eye?: string;
  /**
   * The pages this screen's steps should point at first, before the rest of its menu (backlinks-charts-plan-2026-12-01.md):
   * a Backlinks step about lost links opens Referring domains' lost ones, not Organic search's New and lost keywords.
   */
  links?: ReadonlyArray<{ label: string; href: string }>;
}) {
  const { words, linkWords } = useSeenWords("sites.seen", screen);
  const hrefOf = useSeenHref();
  const siteId = useSiteId();
  useNoteAdvice(siteId, `sites.seen.${screen}`, seen);
  const page = data !== undefined && data !== null ? { screen: `${section}.${eye ?? screen}`, ...(siteId ? { siteId } : {}), data, ...(links ? { links } : {}) } : undefined;
  if (!page && (!seen || seen.says.length === 0)) return null;
  const steps: HakkenSeesStep[] = (seen?.steps ?? []).map((step) => ({ words: words(step), link: linkWords(step.link), ...hrefOf(step.to) }));
  return <HakkenSees says={(seen?.says ?? []).map(words)} steps={steps} advice={seen ? seenAdvice(seen) : screen} {...(page ? { page } : {})} />;
}
