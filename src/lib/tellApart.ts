/**
 * Names that start the same, told apart by how they end. A shop's "Alexander and Wilks - Waltz Round Cupboard Knob on
 * Stepped Rose - Antique Brass - 32mm" and its 38mm were both cut to "Alexander and Wilks - Waltz Round Cupboard…", so three
 * of a chart's ten bars read the same (18 December 2026). Pure, for the charts and the tables alike.
 */

/** A name in two parts: the start, which may be cut, and the end, which is always shown. */
export type ApartName = { start: string; end: string };

/** Letters an end keeps: "Antique Brass - 32mm" is twenty. */
const END_LETTERS = 22;
/** Names with this many first letters the same are cut alike in a table at a laptop's width. */
const SAME_START = 24;

/** The last words of a name that fit, never starting part way through one, without the dash that led to them. */
function lastWords(name: string, most: number): string {
  const whole = name.trimEnd();
  if (whole.length <= most) return whole;
  const cut = whole.slice(-most);
  const from = whole[whole.length - most - 1] === " " ? 0 : cut.indexOf(" ") + 1;
  return cut.slice(from).replace(/^[-–—·|/\s]+/, "");
}

/** Where the word that first differs from any of `others` begins. */
function firstDifferentWord(name: string, others: readonly string[]): number {
  const shared = Math.min(...others.map((other) => {
    let at = 0;
    while (at < name.length && name[at] === other[at]) at += 1;
    return at;
  }));
  return name.lastIndexOf(" ", shared - 1) + 1;
}

/** Each of some names that look alike in two parts, the end of each unlike the others'. */
export function apartFrom(alike: readonly string[], most: number = END_LETTERS): Map<string, ApartName> {
  const names = [...new Set(alike)];
  const ends = new Map(names.map((name) => [name, lastWords(name, most)]));
  return new Map(names.map((name) => {
    const same = names.filter((other) => other !== name && ends.get(other) === ends.get(name));
    if (same.length === 0) {
      const end = ends.get(name)!;
      return [name, { start: name.slice(0, name.trimEnd().length - end.length), end }];
    }
    // They end the same too, so the words that differ, from where they do.
    const at = firstDifferentWord(name, same);
    const end = name.slice(at);
    return [name, { start: name.slice(0, at), end: end.length <= most ? end : `${end.slice(0, most - 1).trimEnd()}…` }];
  }));
}

/** The names among these that start the same as another, each in two parts; a name like no other isn't in it. */
export function tellApart(names: readonly string[], same: number = SAME_START): Map<string, ApartName> {
  const groups = new Map<string, Set<string>>();
  for (const name of names) {
    const start = name.slice(0, same);
    groups.set(start, (groups.get(start) ?? new Set()).add(name));
  }
  return new Map([...groups.values()].filter((group) => group.size > 1).flatMap((group) => [...apartFrom([...group])]));
}
