import { v } from "convex/values";

/** Every kind of change the log holds. */
export const changeKindValidator = v.union(
  v.literal("REPLACED"), v.literal("MERGED"), v.literal("REMOVED"), v.literal("ADDED"),
  v.literal("TOP_REWRITTEN"), v.literal("PRICE_ADDED"), v.literal("PRICE_REMOVED"), v.literal("PROOF_ADDED"), v.literal("PROOF_REMOVED"),
  v.literal("FORM_ADDED"), v.literal("FORM_REMOVED"), v.literal("ASK_MOVED_UP"), v.literal("STRUCTURED_DATA_ADDED"),
  v.literal("PROFILE_CATEGORY_ADDED"), v.literal("PROFILE_CATEGORY_REMOVED"), v.literal("PROFILE_HOURS_CHANGED"), v.literal("PROFILE_NAME_CHANGED"), v.literal("PROFILE_WEBSITE_CHANGED"),
);
/** What followed a change; too early until the days after it are in. */
export const changeResultValidator = v.union(v.literal("LOST"), v.literal("HELD"), v.literal("GREW"), v.literal("TOO_EARLY"));
