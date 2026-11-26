import type { Id } from "@/convex/_generated/dataModel";
import { OTHER_SECTION, type StructureFacts } from "@/convex/utils/structureReview";
import type { PageWords, PlanWords, SectionWords } from "@/convex/utils/structureReviewWords";
import {
  classesSpec, dotsSpec, filtersSpec, gapsSpec, mapSpec, mirrorSpec, movesSpec, pairsSpec, sellsSpec, typesSpec, type ChartWords, type Say, type Spec,
} from "./ReviewCharts";

/**
 * The site structure review's order, shared by the screen and the PDF (site-structure-review-plan-2026-11-26.md): where
 * the website stands, keyword cannibalisation, pages to add, each Classification's section, the blog, filtered pages and
 * the pages that sell; then the plan, keeping the website tidy and what the figures cover.
 */

/** A review as the screen reads it. */
export type ShownReview = {
  review: { _id: Id<"structureReviews">; host: string; status: string; madeAt: number | null; approvedAt: number | null };
  facts: StructureFacts;
  sections: SectionWords[];
  pages: PageWords[];
  plan: PlanWords | null;
};

/** The parts the review draws, in order, from its facts and words: shared by the screen and the PDF's order. */
export function reviewParts(facts: StructureFacts, sections: readonly SectionWords[], t: ChartWords, tc: ChartWords, say: Say): Array<{ id: string; title: string; words: SectionWords | null; charts: Spec[] }> {
  const wordsOf = new Map(sections.map((section) => [section.id, section]));
  const out: Array<{ id: string; title: string; words: SectionWords | null; charts: Spec[] }> = [];
  const add = (id: string, title: string, charts: Array<Spec | null>) => {
    if (!wordsOf.has(id) && charts.every((chart) => chart === null) && !["stands"].includes(id)) return;
    out.push({ id, title, words: wordsOf.get(id) ?? null, charts: charts.filter((chart): chart is Spec => chart !== null) });
  };
  add("stands", t("parts.stands"), [typesSpec(facts, tc, say), classesSpec(facts, tc, say)]);
  add("sharing", t("parts.sharing"), [pairsSpec(facts, tc)]);
  if (facts.gaps.length > 0) add("gaps", t("parts.gaps"), [gapsSpec(facts, tc, say)]);
  for (const section of facts.sections) {
    // The pages with no Classification are "Other pages" beside the Classifications, and "Your pages" when they're all there is.
    const name = section.id !== OTHER_SECTION ? section.name : facts.sections.length === 1 ? t("parts.only") : t("parts.other");
    add(section.id, name, [mirrorSpec(section, name, tc, say, facts.sections.length), mapSpec(facts, section, name, tc, say), movesSpec(facts, section, name, tc, say)]);
  }
  if (facts.blog) add("blog", t("parts.blog"), [dotsSpec(facts, tc, say)]);
  if (facts.filters.pages > 0) add("filters", t("parts.filters"), [filtersSpec(facts, tc, say)]);
  if (facts.analytics && facts.sells.pages.length > 0) add("sells", t("parts.sells"), [sellsSpec(facts, tc, say)]);
  return out;
}

/** What these figures cover, in plain words with their dates. */
export function coverLines(facts: StructureFacts, t: ChartWords, say: Say): string[] {
  return [
    t("cover.console", { from: say.day(facts.span.from), to: say.day(facts.span.to) }),
    ...(facts.recent && facts.before ? [t("cover.moves", { from: say.day(facts.recent.from), to: say.day(facts.recent.to), beforeFrom: say.day(facts.before.from), beforeTo: say.day(facts.before.to) })] : []),
    facts.analytics ? t("cover.analytics", { sale: facts.saleWord, from: say.day(facts.analytics.from), to: say.day(facts.analytics.to) }) : t("cover.noAnalytics", { sale: facts.saleWord }),
    t("cover.counts"),
  ];
}
