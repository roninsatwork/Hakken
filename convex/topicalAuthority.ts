import { v } from "convex/values";
import { internalQuery } from "./_generated/server";
import { memberValidator, teamMember } from "./insightsTeam";

/**
 * Who the Topical Authority specialist is and where its run is kept (topical-authority-agent-2026-12-06.md). The run
 * itself is `topicalAuthorityRun.ts`. What it knows comes from the global wiki (`topicalAuthorityRun.systemFor`); until
 * 8 December 2026 it read every Reading room article on the topic whole, on every call.
 */

const ROLE = "INSIGHTS_TOPICAL_AUTHORITY" as const;

/** The specialist, as the run uses it; null while it isn't made. */
export const specialistInternal = internalQuery({
  args: {},
  returns: v.union(v.null(), memberValidator),
  handler: async (ctx) => await teamMember(ctx, ROLE),
});
