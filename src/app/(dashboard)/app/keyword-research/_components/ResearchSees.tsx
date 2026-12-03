"use client";

import { useTranslations } from "next-intl";
import type { Id } from "@/convex/_generated/dataModel";
import { seenAdvice, type Seen } from "@/convex/utils/hakkenSees";
import { RESEARCH_EYES, researchNamesFrom, type ResearchEye, type ResearchNames } from "@/convex/utils/sees/eyeData/keywordResearch";
import { HakkenSees, type HakkenSeesStep } from "@/src/ui/components/screens/HakkenSees";
import { useSeenWords } from "../../sites/_components/SiteSees";
import { useCountryName } from "./ResearchCells";

/**
 * How a Keyword research page names a search intent and a verdict, for the figures it hands the eye: the screen's own
 * words, through the one mapping Ask Hakken's read uses in English (`researchNamesFrom`).
 */
export function useResearchNames(): ResearchNames {
  const research = useTranslations("keywordResearch");
  const gapIntents = useTranslations("sites.common.intents");
  const countryName = useCountryName();
  return researchNamesFrom((key) => research(key), (key) => gapIntents(key), countryName);
}

/**
 * A Keyword research screen's What Hakken sees box (discovery-detail-and-
 * hakken-sees-plan.md §6): the codes its rules worked out, in this screen's
 * words (`keywordResearch.seen.<screen>`). Its steps lead by address — a
 * lookup's screens, or a website's record of a search — never to a purchase.
 * Nothing while the screen is loading.
 *
 * Since 3 December 2026 (keyword-research-ask-hakken-plan-2026-12-03.md) each page also hands the eye the figures it
 * draws (`data`, built by `eyeData/keywordResearch.ts` from the page's own read), under its key in the eye's list
 * (`eye`): the eye's own rules pick what stands out, and "Ask about this page" starts its chat with them. Never money.
 */
export function ResearchSees({ screen, seen, eye, data, siteId }: {
  screen: string;
  seen: Seen | null | undefined;
  /** The page's key in the eye's list; with `data`, its figures reach the eye. */
  eye?: ResearchEye;
  /** The page's own figures, from the read it draws with; undefined while it loads. */
  data?: unknown;
  /** The website the page measures against, where it has one. */
  siteId?: Id<"companyWebsites"> | null;
}) {
  const { words, linkWords } = useSeenWords("keywordResearch.seen", screen);
  const page = eye && data !== undefined && data !== null ? { screen: RESEARCH_EYES[eye], ...(siteId ? { siteId } : {}), data } : undefined;
  if (!page && (!seen || seen.says.length === 0)) return null;
  const steps: HakkenSeesStep[] = (seen?.steps ?? []).map((step) => ({
    words: words(step),
    link: linkWords(step.link),
    href: step.to.url ?? "",
    ...(step.to.url && !step.to.url.startsWith("/") ? { external: true } : {}),
  }));
  return <HakkenSees says={(seen?.says ?? []).map(words)} steps={steps} advice={seen ? seenAdvice(seen) : screen} {...(page ? { page } : {})} />;
}
