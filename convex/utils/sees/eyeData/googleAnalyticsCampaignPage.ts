import type { readCampaignPage } from "../../../googleAnalyticsCampaignReads";

/**
 * What one campaign's own page hands its eye (`campaigns/campaign/page.tsx`, 18 December 2026), built in one place for the screen
 * and for a chat app's question (`chatAppEyes/googleAnalytics.ts`), so the two can't disagree: its four boxes and the bars of what
 * people did. The chart of its days hands its own part (`campaignsByDayForEye`).
 */
export type CampaignPage = Awaited<ReturnType<typeof readCampaignPage>>;

export type CampaignPageWords = {
  /** The campaign's name and where its link was, as the page says them. */
  name: string;
  place: string;
  /** The boxes' names, and all the campaigns together's. */
  names: { left: string; bought: string; conversions: string; allCampaigns: string };
  /** A thing people did, as the page names it: "Added to basket". */
  thing: (eventName: string) => string;
};

/** Undefined while it's read; null where there's no such campaign in these dates or the dates before. */
export function campaignPageEyeData(page: CampaignPage | undefined, sells: boolean, words: CampaignPageWords) {
  if (page === undefined || page?.preparing) return undefined;
  if (!page) return null;
  const { figures } = page;
  return {
    names: { campaign: words.name, ...words.names },
    sells,
    campaign: {
      name: words.name,
      cameFrom: words.place,
      visits: figures?.visits.now ?? 0,
      visitsBefore: figures?.visits.before ?? null,
      allCampaignVisits: page.allVisits,
      leftStraightAway: figures ? Math.max(0, figures.visits.now - figures.engaged.now) : 0,
      leftStraightAwayBefore: figures && figures.visits.before !== null && figures.engaged.before !== null ? Math.max(0, figures.visits.before - figures.engaged.before) : null,
      ...(sells ? { bought: figures?.bought.now ?? 0, boughtBefore: figures?.bought.before ?? null } : {}),
      conversions: figures?.conversions.now ?? 0,
      conversionsBefore: figures?.conversions.before ?? null,
    },
    whatPeopleDid: page.did.map((one) => ({ name: words.thing(one.event), timesDone: one.times, timesDoneBefore: one.timesBefore, visitsThatDidIt: one.visits })),
  };
}
