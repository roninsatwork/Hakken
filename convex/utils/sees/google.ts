import { seen, toRecord, type Seen, type SeenPhrase, type SeenStep } from "../hakkenSees";

/**
 * What Hakken sees on the two screens left from Google results (docs/plans/active/
 * discovery-detail-and-hakken-sees-plan.md §6): fixed rules over each screen's own rows, most important first. The
 * section's six pages left Visibility on 30 November 2026 (google-results-removal-2026-11-30.md). New and lost still
 * speaks in Wins and losses' words over the same moves (`siteKeywords.listMoves`), and a feature's searches, which the
 * Overview opens, returns its own.
 */

type Maybe<T> = T | null;

/** Organic search → New and lost (once Wins and losses): searches gained against lost at the newest check, the biggest win and the biggest loss. */
export function movesSees(rows: ReadonlyArray<{ keyword: string; position: number | null; volume: number | null; status: string; day: string }>, rankingDay: string): Seen {
  const latest = rows.filter((row) => row.day === rankingDay);
  const wins = latest.filter((row) => row.status === "UP" || row.status === "NEW").sort((left, right) => (right.volume ?? 0) - (left.volume ?? 0));
  const losses = latest.filter((row) => row.status === "DOWN" || row.status === "LOST").sort((left, right) => (right.volume ?? 0) - (left.volume ?? 0));
  if (wins.length === 0 && losses.length === 0) return seen([{ code: "noMoves" }]);
  const loss = losses[0] ?? null;
  const win = wins[0] ?? null;
  const says: Array<Maybe<SeenPhrase>> = [
    { code: "winsLosses", a: wins.length, b: losses.length },
    loss ? (loss.status === "LOST" || loss.position === null ? { code: "biggestLost", text: loss.keyword, a: loss.volume ?? 0 } : { code: "biggestLoss", text: loss.keyword, a: loss.position, b: loss.volume ?? 0 }) : null,
    win && win.position !== null ? { code: "biggestWin", text: win.keyword, a: win.position, b: win.volume ?? 0 } : null,
  ];
  const steps: Array<Maybe<SeenStep>> = [
    loss ? { code: "seeLoss", text: loss.keyword, link: "seeSearch", to: toRecord("keyword", loss.keyword) } : null,
    win ? { code: "seeWin", text: win.keyword, link: "seeSearch", to: toRecord("keyword", win.keyword) } : null,
  ];
  return seen(says, steps);
}

/** One search feature, opened from the Overview: the searches showing it, those you are in it on, and the biggest you are not. */
export function featureRecordSees(rows: ReadonlyArray<{ keyword: string; position: number | null; volume: number | null }>): Seen {
  if (rows.length === 0) return seen([{ code: "none" }]);
  const out = rows.filter((row) => row.position === null).sort((left, right) => (right.volume ?? 0) - (left.volume ?? 0));
  const says: Array<Maybe<SeenPhrase>> = [
    { code: "inIt", a: rows.length - out.length, b: rows.length },
    out[0] ? { code: "biggestOut", text: out[0].keyword, a: out[0].volume ?? 0 } : null,
  ];
  const steps: Array<Maybe<SeenStep>> = [
    out[0] ? { code: "seeSearch", text: out[0].keyword, link: "seeSearch", to: toRecord("keyword", out[0].keyword) } : null,
  ];
  return seen(says, steps);
}
