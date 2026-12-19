"use client";

import { useTranslations } from "next-intl";

/** How many of each a swap moves. */
export type SwapCount = { jobs: number; companies: number; agents: number };

export const swapTotal = (count: SwapCount) => count.jobs + count.companies + count.agents;

/** "9 jobs", "1 job and 5 agents", "2 jobs, 1 company's choice and 5 agents": what a swap moves, said the same on both pages. */
export function useModelSwapWords() {
  const t = useTranslations("ai.models.swap");
  return (count: SwapCount) => {
    const parts = [
      count.jobs ? t("countJobs", { count: count.jobs }) : "",
      count.companies ? t("countCompanies", { count: count.companies }) : "",
      count.agents ? t("countAgents", { count: count.agents }) : "",
    ].filter(Boolean);
    // Joined here, not by `Intl.ListFormat`, whose "en" puts a comma before the last "and".
    return parts.length > 1 ? t("and", { first: parts.slice(0, -1).join(", "), last: parts.at(-1)! }) : (parts[0] ?? "");
  };
}
