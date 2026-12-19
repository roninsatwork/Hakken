import { describe, expect, test } from "vitest";
import { comingInOf, expectedDaysOf, feedUpdates, releasedOnOf, type FeedIncident } from "./googleUpdatesFeed";

/**
 * Google's Search Status page filed as Google updates
 * (search-console-volatility-plan.md, V14), on incidents as Google's feed
 * gave them on 2026-10-11.
 */

const SPAM: FeedIncident = {
  id: "XhUDXP7A67iHCD2kmbVu",
  begin: "2026-09-24T16:15:00+00:00",
  end: "2026-10-08T08:00:00+00:00",
  external_desc: "September 2026 spam update",
  service_name: "Ranking",
  uri: "incidents/XhUDXP7A67iHCD2kmbVu",
  updates: [
    { when: "2026-10-08T08:37:09+00:00", text: "The rollout was complete as of October 8, 2026.", status: "AVAILABLE" },
    {
      when: "2026-09-24T16:15:47+00:00",
      text: "Released the September 2026 spam update <https://developers.google.com/search/docs/appearance/spam-updates>, which applies globally and to all languages. The rollout may take up to two weeks to complete.",
      status: "SERVICE_INFORMATION",
    },
  ],
  most_recent_update: { status: "AVAILABLE" },
};
/** Google's first update announced before it was out, as its feed gave it on 2026-11-25. */
const ANNOUNCED: FeedIncident = {
  id: "Dec2026",
  begin: "2026-11-24T15:02:00+00:00",
  end: null,
  external_desc: "December 2026 core update",
  service_name: "Ranking",
  uri: "incidents/Dec2026",
  updates: [{
    when: "2026-11-24T15:03:11+00:00",
    text: "Preannounced the December 2026 core update, which focuses on multiple improvements to how our systems understand and rank relevant content. This core update applies to all locations and languages where Google Search is available, and our guidance about general core updates <https://developers.google.com/search/docs/appearance/core-updates> applies. This update is scheduled to be released in December 2026.",
    status: "SERVICE_INFORMATION",
  }],
  most_recent_update: { status: "SERVICE_INFORMATION" },
};
const SERVING: FeedIncident = {
  id: "s1", begin: "2026-02-25T10:00:00+00:00", end: "2026-02-25T14:00:00+00:00", external_desc: "Serving was experiencing an issue",
  service_name: "Serving", uri: "incidents/s1", updates: [], most_recent_update: { status: "AVAILABLE" },
};

describe("Google's update list from its Search Status page (V14)", () => {
  test("a ranking update filed as one entered by hand: its title, Google's words without the link, its days and its page", () => {
    expect(feedUpdates([SPAM])).toEqual([{
      titleEn: "September 2026 spam update",
      descriptionEn: "Released the September 2026 spam update, which applies globally and to all languages. The rollout may take up to two weeks to complete.",
      startedOn: "2026-09-24",
      finishedOn: "2026-10-08",
      expectedDays: 14,
      url: "https://status.search.google.com/incidents/XhUDXP7A67iHCD2kmbVu",
    }]);
  });

  test("only ranking updates; one still rolling out has no finish", () => {
    const rolling = { ...SPAM, id: "r", uri: "incidents/r", end: null, most_recent_update: { status: "SERVICE_INFORMATION" } };
    const filed = feedUpdates([SERVING, rolling]);
    expect(filed.map((update) => [update.titleEn, update.finishedOn])).toEqual([["September 2026 spam update", ""]]);
  });

  test("how long Google said it may take", () => {
    expect([
      expectedDaysOf("The rollout may take up to two weeks to complete."),
      expectedDaysOf("The rollout may take a few days to complete."),
      expectedDaysOf("The rollout may take up to 5 days to complete."),
      expectedDaysOf("Released the May 2026 core update."),
    ]).toEqual([14, 3, 5, 14]);
  });

  test("an update Google has only announced is coming, dated the day it was announced, and has not started or finished", () => {
    expect(feedUpdates([ANNOUNCED])).toEqual([expect.objectContaining({
      titleEn: "December 2026 core update",
      startedOn: "2026-11-24",
      finishedOn: "",
      comingIn: "2026-12",
      url: "https://status.search.google.com/incidents/Dec2026",
    })]);
  });

  test("once Google says it is released, it starts on that day, in the words of the release, and is no longer coming", () => {
    const released: FeedIncident = {
      ...ANNOUNCED,
      updates: [
        ...ANNOUNCED.updates!,
        { when: "2026-12-03T16:40:00+00:00", text: "Released the December 2026 core update <https://developers.google.com/search/updates/core-updates>. The rollout may take up to three weeks to complete.", status: "SERVICE_INFORMATION" },
      ],
    };
    const [filed] = feedUpdates([released]);
    expect(filed).toEqual({
      titleEn: "December 2026 core update",
      descriptionEn: "Released the December 2026 core update. The rollout may take up to three weeks to complete.",
      startedOn: "2026-12-03",
      finishedOn: "",
      expectedDays: 21,
      url: "https://status.search.google.com/incidents/Dec2026",
    });
    expect(filed).not.toHaveProperty("comingIn");
  });

  test("a release note that names the day it came out starts on that day, not the day Google posted it (feed, 2026-12-16)", () => {
    const released: FeedIncident = {
      ...ANNOUNCED,
      updates: [
        { when: "2026-12-16T16:35:47+00:00", text: "Released the December 2026 core update on December 2, 2026. This core update applies to all locations and languages where Google Search is available. Our guidance about general core updates <https://developers.google.com/search/updates/core-updates> applies. The rollout may take up to 3 weeks to complete.", status: "SERVICE_INFORMATION" },
        ...ANNOUNCED.updates!,
      ],
    };
    const [filed] = feedUpdates([released]);
    expect(filed).toEqual({
      titleEn: "December 2026 core update",
      descriptionEn: "Released the December 2026 core update on December 2, 2026. This core update applies to all locations and languages where Google Search is available. Our guidance about general core updates applies. The rollout may take up to 3 weeks to complete.",
      startedOn: "2026-12-02",
      finishedOn: "",
      expectedDays: 21,
      url: "https://status.search.google.com/incidents/Dec2026",
    });
  });

  test("an update released in Google's first note keeps the day Google opened it unless the note names another", () => {
    expect(feedUpdates([SPAM])[0].startedOn).toBe("2026-09-24");
    const named = { ...SPAM, updates: [{ ...SPAM.updates![1], text: "Released the September 2026 spam update on September 23, 2026." }] };
    expect(feedUpdates([named])[0].startedOn).toBe("2026-09-23");
  });

  test("the day a release note names: either way round, never one that isn't real or comes after the note", () => {
    expect([
      releasedOnOf("Released the December 2026 core update on December 2, 2026.", "2026-12-16"),
      releasedOnOf("Released the December 2026 core update on 2 December 2026.", "2026-12-16"),
      releasedOnOf("Released the December 2026 core update.", "2026-12-16"),
      releasedOnOf("Released the November 2026 core update on November 31, 2026.", "2026-12-16"),
      releasedOnOf("Released the December 2026 core update on December 20, 2026.", "2026-12-16"),
      releasedOnOf("Released the December 2026 core update on December 16, 2026.", "2026-12-16"),
    ]).toEqual(["2026-12-02", "2026-12-02", "", "", "", "2026-12-16"]);
  });

  test("the month an announcement names, or none", () => {
    expect([
      comingInOf("This update is scheduled to be released in December 2026."),
      comingInOf("Scheduled to be released in january 2027."),
      comingInOf("This update is scheduled to be released in the coming weeks."),
    ]).toEqual(["2026-12", "2027-01", ""]);
  });
});
