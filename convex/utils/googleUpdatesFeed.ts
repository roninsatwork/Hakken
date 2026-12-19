/**
 * Google's Search Status page as Hakken files it (search-console-volatility-
 * plan.md, V14): each ranking incident — "September 2026 spam update" —
 * turned into an update as Admin → Content → Google updates holds one. Pure,
 * so it is tested on Google's own answer.
 */

/** One incident as the page's feed gives it (the fields read). */
export type FeedIncident = {
  id: string;
  begin: string;
  end?: string | null;
  external_desc: string;
  service_name: string;
  uri: string;
  updates?: Array<{ when: string; text: string; status: string }>;
  most_recent_update?: { status: string } | null;
};

/** An update as `fileFeedUpdate` takes it. */
export type FeedUpdate = {
  titleEn: string;
  descriptionEn: string;
  startedOn: string;
  finishedOn: string;
  expectedDays: number;
  url: string;
  /**
   * Set only while Google has announced the update and not yet released it:
   * the month it named, "YYYY-MM", or "" when it named none. Its `startedOn`
   * is then the day Google announced it, not a start (Anthony, 2026-11-25:
   * the December 2026 core update showed as rolling out a week early).
   */
  comingIn?: string;
};

const PAGE = "https://status.search.google.com/";
const WORD_NUMBERS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };

/** "up to two weeks" is 14, "a few days" 3, "up to 5 days" 5; otherwise the 14 Google's updates usually take. */
export function expectedDaysOf(text: string): number {
  const said = text.toLowerCase();
  const span = /up to (\w+) (day|week)s?/.exec(said);
  if (span) {
    const count = WORD_NUMBERS[span[1]] ?? Number(span[1]);
    if (Number.isInteger(count) && count > 0) return span[2] === "week" ? count * 7 : count;
  }
  if (said.includes("a few days")) return 3;
  return 14;
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/** Google's note that the update is out: "Released the December 2026 core update…". */
const isRelease = (text: string) => /^released\b/i.test(text.trim());

/** Google's note that the update is coming, not out: "Preannounced…", "…is scheduled to be released in December 2026". */
const isAnnouncement = (text: string) => /^preannounced\b|\bscheduled to be released\b/i.test(text.trim());

/** The month an announcement names, "YYYY-MM": "scheduled to be released in December 2026" is "2026-12"; "" when it names none. */
export function comingInOf(text: string): string {
  const named = /\bin (january|february|march|april|may|june|july|august|september|october|november|december) (\d{4})\b/i.exec(text);
  if (!named) return "";
  return `${named[2]}-${String(MONTHS.indexOf(named[1].toLowerCase()) + 1).padStart(2, "0")}`;
}

/** Google's words without its links: "Released the update <https://…>, which…" reads "Released the update, which…". */
const withoutLinks = (text: string) => text.replace(/\s*<https?:[^>]*>/g, "").trim();

const MONTH_NAMES = MONTHS.join("|");
/** "on December 2, 2026", as Google writes it. */
const ON_MONTH_DAY = new RegExp(`\\bon (${MONTH_NAMES}) (\\d{1,2}),? (\\d{4})\\b`, "i");
/** "on 2 December 2026", should Google write it the other way round. */
const ON_DAY_MONTH = new RegExp(`\\bon (\\d{1,2}) (${MONTH_NAMES}),? (\\d{4})\\b`, "i");

/**
 * The day a release note says the update came out, "YYYY-MM-DD": "Released the December 2026 core update on December 2,
 * 2026.", posted on 16 December, is "2026-12-02" (Google's feed, 2026-12-16). "" when the note names no day, names one
 * that isn't real, or names one after it was posted.
 */
export function releasedOnOf(text: string, postedOn: string): string {
  const monthFirst = ON_MONTH_DAY.exec(text);
  const dayFirst = monthFirst ? null : ON_DAY_MONTH.exec(text);
  const named = monthFirst ? { month: monthFirst[1], day: monthFirst[2], year: monthFirst[3] } : dayFirst ? { month: dayFirst[2], day: dayFirst[1], year: dayFirst[3] } : null;
  if (!named) return "";
  const month = MONTHS.indexOf(named.month.toLowerCase()) + 1;
  const date = new Date(Date.UTC(Number(named.year), month - 1, Number(named.day)));
  // 31 November rolls on to 1 December: not a real day, so not Google's.
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== Number(named.day)) return "";
  const day = date.toISOString().slice(0, 10);
  return day <= postedOn ? day : "";
}

/**
 * The ranking updates among Google's incidents, oldest first, as Hakken files
 * them. An update starts on the day Google said it released it: the day its
 * release note names, else the day of that note. One Google has only
 * announced is filed as coming, dated the day of the announcement, until a
 * note says it is released, and then takes that note's words.
 */
export function feedUpdates(incidents: readonly FeedIncident[]): FeedUpdate[] {
  return incidents
    .filter((incident) => incident.service_name === "Ranking" && incident.external_desc && incident.begin)
    .map((incident) => {
      const notes = [...(incident.updates ?? [])].sort((left, right) => left.when.localeCompare(right.when));
      const first = notes[0];
      const release = notes.find((note) => isRelease(note.text));
      const coming = !release && first !== undefined && isAnnouncement(first.text);
      // Released in Google's first note, as every update was until December 2026: it started the day Google opened it.
      const notedOn = release && release !== first ? release.when.slice(0, 10) : incident.begin.slice(0, 10);
      // Google said on 16 December 2026 that its December core update was released on 2 December: the day it names wins.
      const startedOn = (release && releasedOnOf(withoutLinks(release.text), release.when.slice(0, 10))) || notedOn;
      const description = withoutLinks((release ?? first)?.text ?? incident.external_desc);
      // Finished once Google says it is complete: its end is the day the rollout ended.
      const done = !coming && incident.most_recent_update?.status === "AVAILABLE" && incident.end;
      return {
        titleEn: incident.external_desc.trim(),
        descriptionEn: description,
        startedOn,
        finishedOn: done ? incident.end!.slice(0, 10) : "",
        expectedDays: expectedDaysOf(description),
        url: `${PAGE}${incident.uri}`,
        ...(coming ? { comingIn: comingInOf(description) } : {}),
      };
    })
    .sort((left, right) => left.startedOn.localeCompare(right.startedOn));
}
