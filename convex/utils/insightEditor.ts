/**
 * A number typed in words of a finding, its named facts taken out: years,
 * and spans of days, weeks, months or years ("the last 12 months"), are the
 * only numbers a specialist may type.
 */
export function typedNumbers(text: string): string[] {
  // A score's scale straight after its key ("[[volatility.highest]] out of 10") is the rule every writer keeps
  // (`answerRules.ts`), never a typed figure.
  const bare = text.replace(/\]\]\s*out of \d+\b/gi, "]]").replace(/\[\[[^\]]+\]\]/g, " ");
  const found: string[] = [];
  // A digit inside a name — a website ("handles4doors.co.uk"), a product ("M4 bolt", "Waltz knob 32mm") — is part of the
  // name, not a figure; a figure with its unit ("70k", "3x") still is. The whole number is taken at once: matched a digit
  // at a time, "32mm" left "3" behind as a typed figure, and a product's page was sent back twice (2026-11-03).
  for (const match of bare.matchAll(/(?<![A-Za-z\d])\d(?:[\d,.]*\d)?%?/g)) {
    const value = match[0];
    const after = bare.slice((match.index ?? 0) + value.length, (match.index ?? 0) + value.length + 12).toLowerCase();
    if (/^[a-z]{2}/.test(after)) continue;
    if (/^(19|20)\d\d$/.test(value)) continue;
    if (/^\s*(day|days|week|weeks|month|months|year|years)\b/.test(after)) continue;
    // "For every 100 visits" is the measure's own words, which the writer is told to use, never a figure it made up: read as
    // one, it sent back four of six presses on Services (eye-code-first-brief-plan-2026-11-07.md). So is Search Console's
    // "clicks for every 1,000 times shown" (`clicksPerThousand`): it sent back Performance's first press (2026-11-17).
    if (/^(100|1,000|1000)$/.test(value) && /\b(every|per|each)\s+$/i.test(bare.slice(Math.max(0, (match.index ?? 0) - 8), match.index ?? 0))) continue;
    // A place on Google said by its number, "at place 1", "places 4 to 10", names the place as the findings do ("The whole
    // website at place 1"), never a figure: read as one, it sent back a keyword's first press (2026-11-17). A place with a
    // decimal is an average position, a figure, and still counts; so does a move ("rose 3 places").
    const leading = bare.slice(Math.max(0, (match.index ?? 0) - 16), match.index ?? 0);
    if (/^\d+$/.test(value) && (/\bplaces?\s+$/i.test(leading) || /\bplaces\s+\d+\s*(to|and|–|-)\s*$/i.test(leading))) continue;
    found.push(value);
  }
  return found;
}

/**
 * Whether a move between two counts could be chance (I29): counts move by
 * about their square root on their own, so a change smaller than twice that
 * is too small to call. Only a comparison that claims a change is tested — a
 * tenth or more either way; two counts within a tenth of each other are said
 * to have held, which is what chance looks like and needs no test.
 */
export function couldBeChance(a: number, b: number): boolean {
  if (a < 0 || b < 0) return false;
  const total = a + b;
  if (total === 0) return true;
  return Math.abs(a - b) / Math.sqrt(total) < 2;
}
