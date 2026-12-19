import { fileNameOf } from "./sitemapReading";

/**
 * What came of a website's sitemap, in plain words, for the log of the run that collected it in Admin
 * (docs/plans/active/sitemap-and-freshness-plan-2026-12-18.md, step 3): the pages found, each file that wasn't read and
 * why, or why none was.
 */
export type SitemapCame =
  | { kind: "ALREADY" }
  | { kind: "READ"; pages: number; cut: boolean; files: ReadonlyArray<{ url: string; pages: number; problem?: string }> }
  | { kind: "FAILED"; why: string | null; againMs: number | null };

/** Files not read that a line names before the rest are counted. */
const FILES_NAMED = 5;

/** Why one file wasn't read, or the website not reached, from its code (`SitemapProblem`). */
export function problemWords(problem: string): string {
  const [code, more] = problem.split(":");
  if (code === "MISSING") return "it isn't there";
  if (code === "ANSWERED") return `the website answered ${more}`;
  if (code === "TIMEOUT") return "it took too long to answer";
  if (code === "TOO_LARGE") return "it's bigger than 50 MB";
  if (code === "REFUSED") return "its address can't be opened from here";
  if (code === "OTHER_WEBSITE") return "it's on another website";
  if (code === "NOT_A_SITEMAP") return "it isn't a sitemap";
  if (code === "TOO_DEEP") return "it's listed too many files deep";
  if (code === "UNREAD") return `time ran out with ${more} left`;
  return "the connection broke";
}

const count = (value: number, one: string, many: string) => `${value.toLocaleString("en-GB")} ${value === 1 ? one : many}`;
const HOUR_MS = 60 * 60 * 1000;

export function sitemapLine(came: SitemapCame): { text: string; failed: boolean } {
  if (came.kind === "ALREADY") return { text: "Read earlier today, so it wasn't read again.", failed: false };
  if (came.kind === "FAILED") {
    const why = came.why ? ` (${problemWords(came.why)})` : "";
    const again = came.againMs === null
      ? "The next monthly collection tries again."
      : `It's tried again in ${count(Math.round(came.againMs / HOUR_MS), "hour", "hours")}.`;
    return { text: `The website couldn't be reached${why}. ${again}`, failed: true };
  }
  const read = came.files.filter((file) => !file.problem);
  const unread = came.files.filter((file) => file.problem);
  if (read.length === 0 && unread.length === 0) return { text: "No sitemap was found.", failed: false };
  const named = unread.slice(0, FILES_NAMED).map((file) => `${fileNameOf(file.url)} (${problemWords(file.problem!)})`).join(", ");
  const rest = unread.length > FILES_NAMED ? ` and ${unread.length - FILES_NAMED} more` : "";
  return {
    text: [
      `${count(came.pages, "page", "pages")} found in ${count(read.length, "file", "files")}.`,
      ...(came.cut ? ["It lists more, and the limit for this website was reached."] : []),
      ...(unread.length > 0 ? [`Not read: ${named}${rest}.`] : []),
    ].join(" "),
    failed: came.pages === 0,
  };
}
