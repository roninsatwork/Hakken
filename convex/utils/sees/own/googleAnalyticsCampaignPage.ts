import { isNumber, isRow, moved, partWithFacts, rowsOf, type OwnFound, type Row } from "./shared";
import { headline, nameIn, namesOf } from "./googleAnalyticsShared";

/** Fewer visits than this make a share too small to trust: ten, as on a group of visitors' page. */
const SHARE_FROM = 10;
/** A thing done fewer times than this in both spans moves by chance. */
const TIMES_LEAST = 10;
/** A thing done has to have moved by this much to be worth its own line: a tenth. */
const DID_MOVED = 0.1;
/** The things done most that are said: the two that the most visits did. */
const DID_SAID = 2;

/**
 * One campaign's own page (18 December 2026), from `campaignPageEyeData`: its visits against the dates before, its share of all
 * the campaigns' visits, how many left straight away, what was bought or done and whether that moved, what the most visits did,
 * and the thing done that moved most. Only what its boxes and bars show. It's never set against another campaign, as the page
 * shows no other.
 */
export function campaignPageFindings(data: Row): OwnFound[] {
  const names = namesOf(data);
  const campaign = isRow(data.campaign) ? data.campaign : null;
  if (!campaign || !isNumber(campaign.visits)) return [];
  const name = nameIn(names, "campaign", "This campaign");
  const visits = campaign.visits;
  const sells = data.sells !== false;
  const done = sells
    ? { name: nameIn(names, "bought", "Bought"), measure: "bought", now: campaign.bought, before: campaign.boughtBefore }
    : { name: nameIn(names, "conversions", "Events"), measure: "conversions", now: campaign.conversions, before: campaign.conversionsBefore };
  const found: OwnFound[] = [];
  const head = headline("campaign", name, "visits", visits, campaign.visitsBefore, done);
  if (head) found.push(head);
  const ofVisits = { of: `${name}'s visits` };
  if (visits > 0 && isNumber(campaign.allCampaignVisits) && campaign.allCampaignVisits > visits) {
    found.push(partWithFacts("share", name, "visits", visits, campaign.allCampaignVisits, 1.25, { of: nameIn(names, "allCampaigns", "All campaign visits") }));
  }
  if (visits >= SHARE_FROM && isNumber(campaign.leftStraightAway)) {
    found.push(partWithFacts("left", nameIn(names, "left", "Left straight away"), "visits", campaign.leftStraightAway, visits, 1.2, ofVisits));
  }
  // What was bought (or done), in its own line where there's a figure to set it against.
  if (isNumber(done.now) && isNumber(done.before) && done.before > 0 && done.now !== done.before) {
    found.push(moved("done", done.name, done.measure, done.now, done.before, 1.15 + Math.min(0.5, Math.abs(done.now - done.before) / done.before / 2)));
  }
  const did = rowsOf(data.whatPeopleDid).flatMap((row) => (typeof row.name === "string" && isNumber(row.timesDone)
    ? [{ name: row.name, times: row.timesDone, before: isNumber(row.timesDoneBefore) ? row.timesDoneBefore : null, visits: isNumber(row.visitsThatDidIt) ? row.visitsThatDidIt : null }]
    : []));
  if (visits >= SHARE_FROM) {
    const most = did.filter((one) => (one.visits ?? 0) > 0).sort((left, right) => (right.visits ?? 0) - (left.visits ?? 0)).slice(0, DID_SAID);
    most.forEach((one, at) => found.push(partWithFacts(`did${at}`, one.name, "visits", Math.min(one.visits ?? 0, visits), visits, 1.1 - at / 10, ofVisits)));
  }
  const mover = did
    .flatMap((one) => (one.before !== null && one.before > 0 && Math.max(one.times, one.before) >= TIMES_LEAST ? [{ ...one, was: one.before, change: Math.abs(one.times - one.before) / one.before }] : []))
    .filter((one) => one.change >= DID_MOVED)
    .sort((left, right) => Math.abs(right.times - right.was) - Math.abs(left.times - left.was))[0];
  if (mover) found.push(moved("didMoved", mover.name, "timesDone", mover.times, mover.was, 0.95));
  return found;
}
