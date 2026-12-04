import type { Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { MENU_FEATURES, type MenuFeature } from "./utils/coreModules";
import { menuFeaturesFor } from "./utils/featureSwitchReads";

/**
 * Which of the newer kinds of data a company buys on its schedule. Since 25 November 2026 each follows the section that
 * shows it, switched on and off on the Features pages, a company's own and System Settings → Features for everyone
 * (Anthony: "i want to remove the settings from that page and make the feature page the toggle ... so turning on
 * generative search does all this at the company and global level"; the mapping agreed the same day). A section on buys
 * its kinds of data on the company's runs; a section off buys none of them, and a button that would buy one (Find, on
 * Your listings) says so rather than buying. The per-company switches on the Schedules page (2026-10-09, "hold until I
 * say") are gone; their saved rows (`collectionParts`) are no longer read.
 */

export const COLLECTION_PARTS = ["local", "reviews", "aiApps", "aiDemand", "brandRadar", "chatGptMentions", "webMentions", "buyerPanel"] as const;
export type CollectionPart = (typeof COLLECTION_PARTS)[number];
export type CollectionParts = Record<CollectionPart, boolean>;

/**
 * The section each kind of data follows: what shows it. AI demand's page and its buying were retired on 24 November 2026
 * (3fe17627), and Insights' panel and ChatGPT mentions on 4 December 2026, so they follow nothing and are never bought.
 */
export const PART_FEATURE: Readonly<Record<CollectionPart, MenuFeature | null>> = {
  // Visibility's Local, Reviews and Mentions pages.
  local: MENU_FEATURES.visibility,
  reviews: MENU_FEATURES.visibility,
  // Brand radar's pages moved to Generative Search on 26 November 2026, and their buying with them
  // (brand-radar-generative-search-plan-2026-11-26.md, step 2).
  brandRadar: MENU_FEATURES.generativeSearch,
  webMentions: MENU_FEATURES.visibility,
  // The assistants' apps: Generative Search's cards, map and pages read, and Google AI Mode's answers.
  aiApps: MENU_FEATURES.generativeSearch,
  // Insights' buyer-question panel and its AI search's ChatGPT mentions: only Insights showed them, and they went with
  // the section on 4 December 2026, so they follow nothing and are never bought (insights-removal-2026-12-04.md).
  buyerPanel: null,
  chatGptMentions: null,
  aiDemand: null,
};

type Reader = { db: QueryCtx["db"] };

/** A company's kinds of data: each on while the section it follows is on for the company. */
export async function readCollectionParts(ctx: Reader, companyId: Id<"companies">): Promise<CollectionParts> {
  const on = new Set<MenuFeature>(await menuFeaturesFor(ctx, companyId));
  return Object.fromEntries(COLLECTION_PARTS.map((part) => {
    const feature = PART_FEATURE[part];
    return [part, feature !== null && on.has(feature)];
  })) as CollectionParts;
}

export async function partIsOn(ctx: Reader, companyId: Id<"companies">, part: CollectionPart): Promise<boolean> {
  return (await readCollectionParts(ctx, companyId))[part];
}
