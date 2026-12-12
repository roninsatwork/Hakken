"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

/**
 * The company's own website the Reading room's eye writes for: the first own one, as the client Dashboard's eye uses
 * (`app/page.tsx`). A story's page holds no website of its own, so a press on its eye says what the story means for this
 * one (advice-in-ask-hakken-2026-12-12.md, question 5). None for a company with no website of its own, and then no eye.
 */
export function useOwnWebsite(): Id<"companyWebsites"> | undefined {
  const holds = useQuery(api.sites.listPickerHolds, {});
  return holds?.find((hold) => hold.relationship === "OWNED")?.siteId as Id<"companyWebsites"> | undefined;
}
