"use client";

import { useEffect } from "react";
import { useMutation, useQuery } from "convex/react";
import { readOnly } from "@/src/lib/leaveWarning";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Meter } from "@/src/ui/components/screens/Meter";
import { Notice } from "@/src/ui/components/screens/Notice";
import { formatDay } from "../../sites/_components/siteFormat";
import { useSearchConsoleRange } from "./useSearchConsole";

/**
 * A screen's lists being caught up (`convex/searchConsoleCatchUp.ts`): added
 * up after each night's fetch, they end before the newest day collected only
 * when a night's add-up failed or is still going. A screen reading them then shows what is
 * held at once, asks for them to be added up, and says so here with how far
 * along it is; the lists swap in whole when done and the screen updates itself
 * (Anthony, 2026-10-05 — the picture `catching-up.png`).
 */
export function SearchConsoleCatchUp({ siteId, newestDay }: { siteId: Id<"companyWebsites">; newestDay: string | null | undefined }) {
  const t = useTranslations("searchConsole.catchUp");
  const range = useSearchConsoleRange(newestDay);
  // Custom dates have no ready-made list to catch up: they are asked of Google live, so no period is sent.
  const period = range.period === "custom" ? undefined : range.period;
  const dates = { siteId, from: range.from, to: range.to, ...(period ? { period } : {}) };
  const state = useQuery(api.searchConsoleCatchUp.searchConsoleCatchUp, dates);
  const request = useMutation(api.searchConsoleCatchUp.requestSearchConsoleCatchUp);
  const behind = state?.behind === true;
  useEffect(() => {
    // Asked once for these dates; the server asks for the work at most once in ten minutes whoever else is looking.
    // Bookkeeping, not a person's change: leaving while it's on its way never asks "Leave site?" (`readOnly`).
    if (behind) readOnly(request({ siteId, from: range.from, to: range.to, ...(period ? { period } : {}) }), "mutation").catch(() => undefined);
  }, [behind, request, siteId, range.from, range.to, period]);
  if (!state?.behind || !state.heldTo || !state.newest) return null;
  const share = state.progress && state.progress.parts > 0 ? state.progress.done / state.progress.parts : 0;
  return (
    <Notice>
      <span className="flex flex-col gap-2">
        <span>
          <span className="font-medium text-foreground">{t("held", { day: formatDay(state.heldTo) })}</span>{" "}
          {t("bringing", { day: formatDay(state.newest) })}
        </span>
        <Meter value={share} size="md" />
      </span>
    </Notice>
  );
}
