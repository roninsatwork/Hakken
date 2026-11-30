import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";

/**
 * A scheduled check's name in an address (docs/plans/active/usage-for-clients-plan-2026-11-23.md, row 7): a Hakken
 * task by its id, any other check by its kind of work and website, as Coming up's read groups them.
 */

export type ScheduledCheck = NonNullable<FunctionReturnType<typeof api.creditUsage.usageComingUp>>["checks"][number];

export function checkKey(check: Pick<ScheduledCheck, "taskId" | "kind" | "website">): string {
  return check.taskId ? `task:${check.taskId}` : `${check.kind}:${check.website?.websiteId ?? "none"}`;
}

/** A check's own page. */
export function checkHref(check: Pick<ScheduledCheck, "taskId" | "kind" | "website">): string {
  return `/app/usage/coming-up/check?key=${encodeURIComponent(checkKey(check))}`;
}
