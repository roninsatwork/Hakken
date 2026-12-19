"use client";

import { useEffect } from "react";
import { useMutation } from "convex/react";
import { readOnly } from "@/src/lib/leaveWarning";
import { usePathname } from "next/navigation";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { seenAdvice, type Seen } from "@/convex/utils/hakkenSees";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import type { CalendarPeriod } from "@/convex/utils/calendarPeriods";

/** The dates chosen on the screen: a period of the Dates menu, or a first and last day. */
export type DatesShown = { period: CalendarPeriod } | { from: string; to: string };

/** Boxes already saved this visit: each screen's advice once a day, not once a render. */
const noted = new Set<string>();

/**
 * A screen's What Hakken sees saved as it shows (search-console-volatility-
 * plan.md §8, HS5; `hakkenAdvice.ts`): so Ask Hakken says what the screen
 * says, and the company keeps a record of what Hakken advised. `screen` is
 * the box's words — "searchConsole.seen.volatility". The server takes only
 * the screen's own sentences; a save that fails is tried again next time.
 * `shown` is the dates chosen, so a figure is never repeated for other dates.
 */
export function useNoteAdvice(siteId: Id<"companyWebsites"> | null | undefined, screen: string, seen: Seen | null | undefined, currency?: string | null, shown?: DatesShown | null) {
  const note = useMutation(api.hakkenAdvice.noteAdvice);
  const action = useAdminAction({ scope: "hakken-advice" });
  const path = usePathname() ?? "";
  const day = new Date().toISOString().slice(0, 10);
  const key = siteId && seen && seen.says.length > 0 ? `${siteId}|${screen}|${day}|${seenAdvice(seen)}|${JSON.stringify(seen)}|${JSON.stringify(shown ?? null)}` : null;
  useEffect(() => {
    if (!key || !siteId || !seen || noted.has(key) || !path.startsWith("/app/")) return;
    noted.add(key);
    // Nobody pressed anything: a failure is reported once, never shown, and tried again the next time the box shows.
    void action
      // Bookkeeping, not a person's change: leaving while it's on its way never asks "Leave site?" (`readOnly`).
      .run(() => readOnly(note({ siteId, screen, path, seen, ...(currency ? { currency } : {}), ...(shown ? { shown } : {}) }), "mutation"), { key, suppressErrorToast: true, backgroundRetry: true })
      .then((outcome) => {
        if (!outcome.ok) noted.delete(key);
      });
    // The key holds the box and the day: a new box, or a new day, saves again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
