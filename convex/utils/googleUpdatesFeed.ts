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
  /**
   * The day Google posted the release, sent only when its words name an earlier one: what Hakken filed as the start before
   * it read those words, so a row already held on that day is put right (19 December 2026).
   */
  postedOn?: string;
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

/**
 * The day a release note says the update came out, when it names one: "Released the December 2026 core update on December
 * 2, 2026", posted on 16 December. The post's day made that update 2 days long when it ran for 16. Null when the note
 * names no day, or one after the note itself, which would be a typing slip.
 */
export function releasedOnOf(text: string, postedOn: string): string | null {
  const named = /\bon (january|february|march|april|may|june|july|august|september|october|november|december) (\d{1,2}), (\d{4})\b/i.exec(withoutLinks(text).split(/\.\s/)[0]);
  if (!named) return null;
  const day = `${named[3]}-${String(MONTHS.indexOf(named[1].toLowerCase()) + 1).padStart(2, "0")}-${named[2].padStart(2, "0")}`;
  const real = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(real.getTime()) || real.toISOString().slice(0, 10) !== day || day > postedOn ? null : day;
}

/** Google's words without its links: "Released the update <https://…>, which…" reads "Released the update, which…". */
const withoutLinks = (text: string) => text.replace(/\s*<https?:[^>]*>/g, "").trim();

/**
 * The ranking updates among Google's incidents, oldest first, as Hakken files
 * them. An update starts on the day Google said it released it. One Google
 * has only announced is filed as coming, dated the day of the announcement,
 * until a note says it is released: the day that note names is its start, or
 * the note's own day when it names none, and its words the update's.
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
      const postedOn = release && release !== first ? release.when.slice(0, 10) : incident.begin.slice(0, 10);
      const startedOn = (release && releasedOnOf(release.text, postedOn)) ?? postedOn;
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
        ...(startedOn !== postedOn ? { postedOn } : {}),
        ...(coming ? { comingIn: comingInOf(description) } : {}),
      };
    })
    .sort((left, right) => left.startedOn.localeCompare(right.startedOn));
}
