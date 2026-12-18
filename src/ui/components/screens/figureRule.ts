/**
 * The rule for the line under a figure's number (Anthony, 17 December 2026: "i want to add a (i) button to each hero
 * box which contains the text that's underneath the numbers - we can then remove the second text from the hero boxes").
 * Under the number there's the move and nothing else, on one line: "▲ 4 more", "▼ 2.4% fewer", "No change", "New".
 * What it's set against, "than the same days last month", and any note, "Google's own average", go in the (i)
 * (`useFigureAbout`, `ChangeLine`'s `against`).
 *
 * `Figure` tells the tests' setup its name and the words under each number as it draws (`vitest.setup.ts`, `src/test/figureRule.ts`),
 * so a box that still says more, or whose name doesn't fit on one line, fails its screen's tests.
 * docs/design-system/components/Figure.
 */

/** The most words under a number: "▼ 6.2 places worse" is four. */
export const MOST_FIGURE_LINE_WORDS = 4;

/** Words that join a move to what it's set against, or a note to a move: they belong in the (i). */
const JOINS = /·|\b(than|since|against|compared|versus|vs|on the|before|last (week|month|year)|same days|of all|out of)\b/i;

/** Why the words under a figure's number break the rule, or null when they keep it. */
export function figureLineFault(label: string, line: string): string | null {
  const words = line.replace(/[▲▼]/g, " ").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  if (!JOINS.test(line) && words.length <= MOST_FIGURE_LINE_WORDS) return null;
  return `The ${label} figure says "${line}" under its number. Only the move goes there, such as "▲ 4 more". What it's `
    + `set against, and any note, go in the (i): give ChangeLine its \`against\`, or call useFigureAbout `
    + `(docs/design-system/components/Figure).`;
}

/**
 * A box's name is one line, never cut, on every box on the site (Anthony, 17 December 2026: "one line headings only",
 * then "we can't have the titles being too long on any box on the site", "this is across the site please"). Measured in
 * his Chrome on 17 December 2026: a row of four beside a side menu at 1,330 wide leaves 748px for the row, 40px of each
 * box is its sides, the (i) takes 19px and the arrow 20px. The name is Inter 500 11px in capitals, 0.88px apart; these
 * are each capital's width in it, from the browser's own measure (within 3px of the page on every name tried).
 */
export const FIGURE_ROW_WIDTH = 748;
const FIGURE_SIDES = 40;
const INFO_WIDTH = 19;
const ARROW_WIDTH = 20;
const LETTER_GAP = 0.88;
const CAPITALS: Readonly<Record<string, number>> = {
  A: 7.8, B: 7.22, C: 8.07, D: 7.94, E: 6.64, F: 6.48, G: 8.22, H: 8.19, I: 3, J: 6.33, K: 7.56, L: 6.22, M: 10.04,
  N: 8.32, O: 8.43, P: 7.06, Q: 8.46, R: 7.13, S: 7.11, T: 7.18, U: 8.14, V: 7.8, W: 11.03, X: 7.71, Y: 7.66, Z: 7.05,
  0: 7.1, 1: 4.56, 2: 6.78, 3: 6.9, 4: 7.22, 5: 6.63, 6: 6.93, 7: 6.28, 8: 6.92, 9: 6.93,
  " ": 2.93, "!": 3.35, "#": 7.02, "%": 10.92, "&": 7.19, "'": 3.44, "’": 3.05, "(": 4.06, ")": 4.06, "+": 7.34,
  ",": 3.34, "-": 5.09, "–": 5.5, ".": 3.34, "/": 4.07, ":": 3.34, "?": 5.8,
};
/** A letter not in the list counts as the widest capital, so a name in another alphabet is never let through. */
const UNKNOWN_LETTER = 11.03;

/** How wide a box's name is drawn, in pixels. */
export function figureNameWidth(label: string): number {
  return [...label.toUpperCase()].reduce((sum, letter) => sum + (CAPITALS[letter] ?? UNKNOWN_LETTER) + LETTER_GAP, 0);
}

export type FigureShape = { label: string; line: string; columns: number; info: boolean; opens: boolean; fromData?: boolean };

/** A name a test's stand-in translator left as its message key ("searchConsole.figures.ctr"): not words anyone reads. */
const MESSAGE_KEY = /^[a-z][\w-]*(\.[\w-]+)+( |$)/;

/** Why a box's name doesn't fit on one line at 1,330 wide, or null when it does. */
export function figureNameFault({ label, columns, info, opens, fromData }: FigureShape): string | null {
  // A name from the client's own data (a conversion's name) can't be made shorter: it's cut, and whole on hover.
  if (fromData || MESSAGE_KEY.test(label)) return null;
  const room = FIGURE_ROW_WIDTH / columns - FIGURE_SIDES - (info ? INFO_WIDTH : 0) - (opens ? ARROW_WIDTH : 0);
  const width = figureNameWidth(label);
  if (width <= room) return null;
  return `The box named "${label}" is ${Math.round(width)}px wide, and a box ${columns === 1 ? "on its own" : `in a row of ${columns}`} `
    + `has ${Math.round(room)}px for its name at 1,330 wide. A box's name is one line, never cut: give it a shorter name and `
    + `say the rest in its (i), with Figure's \`about\` (docs/design-system/components/Figure).`;
}

declare global {
  // Set only by the tests' setup; nothing in the app sets it, so the app's figures never pay for it.
  var __hakkenFigureDrawn: ((shape: FigureShape) => void) | undefined;
}

/** Called by `Figure` once drawn: tells the tests' setup its name and the words under its number, and does nothing in the app. */
export function tellFigureDrawn(shape: Omit<FigureShape, "line">, under: HTMLElement | null): void {
  const listen = globalThis.__hakkenFigureDrawn;
  if (!listen) return;
  listen({ ...shape, line: (under?.textContent ?? "").replace(/\s+/g, " ").trim() });
}
