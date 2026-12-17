"use client";

import { useState } from "react";
import { periodSpan, ukDay } from "@/convex/utils/calendarPeriods";
import { isCustomDates, type DateChoice } from "@/src/ui/components/screens/DatesMenu";

const DAY_END_MS = 86_399_999;

/**
 * The kit's Dates menu on an admin usage screen (Running costs, a company's AI
 * usage), in place of the old Presets and Custom Range picker (Anthony,
 * 17 December 2026: "this is the old style"). The analytics reads take a first
 * and a last day, so each choice is sent as those two days, worked out by the
 * same rule every client section uses (`periodSpan`). Opens on This month, as
 * every Dates menu does.
 */
export function useAdminDates() {
  const [choice, setChoice] = useState<DateChoice>({ period: "thisMonth" });
  const today = ukDay();
  const span = isCustomDates(choice) ? { from: choice.from, to: choice.to } : periodSpan(choice.period, today, today) ?? { from: today, to: today };

  return {
    choice,
    setChoice,
    /** The analytics reads' arguments for the chosen days, each day whole. */
    range: {
      timeframe: "custom" as const,
      customStart: Date.parse(span.from),
      customEnd: Date.parse(span.to) + DAY_END_MS,
    },
  };
}
