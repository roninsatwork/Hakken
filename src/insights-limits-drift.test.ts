import fs from 'fs';
import path from 'path';
import { describe, expect, test } from 'vitest';
import { readRepoFile, relativePath, repoRoot, walkFiles } from './test/driftUtils';

/**
 * No limit gets into Insights code unseen (Anthony, 11 December 2026: "why these fuckign caps taht are hidden", then "all
 * the fuckign time hidden", then "add teh cehck"). A number that limits what's bought, read, given, kept or waited for is a
 * named constant, and each is listed by name in a plan's "Every limit" section, which Anthony reads. A bare number in a
 * `.take(…)` or a `.slice(0, …)` fails, as it can't be listed.
 *
 * The ones in Insights code the day this came in that no plan listed are frozen in scripts/insights-limits-allowlist.json.
 * It may shrink, never grow: adding an entry is not the fix. List the limit in its plan, and tell Anthony, before it's built.
 */

const ALLOWLIST = 'scripts/insights-limits-allowlist.json';
/** Entries the frozen list held the day it came in. Lower it when entries come off; never raise it. */
const FROZEN_MOST = 181;

/** Insights' code: Topical Maps, Topics Compared, key topics, the SEO Report, the Insights team and the eye's findings. */
const INSIGHTS_CODE = [
  /^convex\/(insights|keyTopic|map|seoReport|siteAuditPageReads|sitePageLinks|topic)[^/]*\.ts$/,
  /^convex\/utils\/(harmonicCentrality|keyTopics|seoReport|topic)[^/]*\.ts$/,
  /^convex\/utils\/sees\/own\/insights[^/]*\.ts$/,
];
const NAMED = /^(?:export )?const ([A-Z][A-Z0-9_]*) = ([0-9(][0-9_ *./()+-]*);/gm;
/** A bare number taken or cut to. A month cut from a date ("2026-12-11".slice(0, 7)) isn't a limit. */
const BARE = /(?<!toISOString\(\))\.(take\(\s*[0-9][0-9_]*\s*\)|slice\(0,\s*[0-9][0-9_]*\s*\))/g;

const insightsFiles = () => walkFiles(path.join(repoRoot, 'convex'), new Set(['.ts']))
  .map(relativePath)
  .filter((file) => !file.endsWith('.test.ts') && INSIGHTS_CODE.some((pattern) => pattern.test(file)))
  .sort();

/** Every name in backticks under a heading that says "Every limit", in any plan. */
const listedInPlans = () => {
  const listed = new Set<string>();
  for (const file of walkFiles(path.join(repoRoot, 'docs/plans'), new Set(['.md']))) {
    const text = fs.readFileSync(file, 'utf8');
    for (const section of text.matchAll(/^(#+) [^\n]*Every limit[^\n]*\n([\s\S]*?)(?=^#{1,2} |$(?![\s\S]))/gm)) {
      for (const name of (section[2] ?? '').matchAll(/`([A-Z][A-Z0-9_]*)`/g)) listed.add(name[1]!);
    }
  }
  return listed;
};

const limitsInCode = () => insightsFiles().flatMap((file) => {
  const text = readRepoFile(file);
  return [
    ...[...text.matchAll(NAMED)].map((match) => ({ entry: `${file} ${match[1]}`, name: match[1]!, bare: false })),
    ...[...text.matchAll(BARE)].map((match) => ({ entry: `${file} .${match[1]!.replace(/\s+/g, '')}`, name: null, bare: true })),
  ];
});

const frozen = (): string[] => JSON.parse(readRepoFile(ALLOWLIST)).entries;

/** What's left of `entries` once each frozen entry has taken one of its own. */
const beyondFrozen = (entries: readonly string[], held: readonly string[]) => {
  const left = new Map<string, number>();
  for (const entry of held) left.set(entry, (left.get(entry) ?? 0) + 1);
  return entries.filter((entry) => {
    const count = left.get(entry) ?? 0;
    if (count > 0) left.set(entry, count - 1);
    return count === 0;
  });
};

describe('every limit in Insights code is on its plan\'s list', () => {
  test('a named limit is listed in a plan\'s "Every limit" section', () => {
    const listed = listedInPlans();
    const unlisted = limitsInCode().filter((limit) => !limit.bare && !listed.has(limit.name!)).map((limit) => limit.entry);
    expect(beyondFrozen(unlisted, frozen()), 'List each limit in its plan\'s "Every limit" section and tell Anthony before it\'s built').toEqual([]);
  });

  test('no limit is a bare number in a .take(…) or a .slice(0, …)', () => {
    const bare = limitsInCode().filter((limit) => limit.bare).map((limit) => limit.entry);
    expect(beyondFrozen(bare, frozen()), 'Give the number a name, and list it in its plan\'s "Every limit" section').toEqual([]);
  });

  test('the frozen list only shrinks', () => {
    const listed = listedInPlans();
    const inCode = limitsInCode().filter((limit) => limit.bare || !listed.has(limit.name!)).map((limit) => limit.entry);
    expect(frozen().length, `${ALLOWLIST} grew: list the limit in its plan instead`).toBeLessThanOrEqual(FROZEN_MOST);
    expect(beyondFrozen(frozen(), inCode), `Take these off ${ALLOWLIST}: they're listed in a plan or gone from the code`).toEqual([]);
  });

  test('it finds a named limit, a bare one, and leaves a month cut from a date alone', () => {
    const sample = 'const POOL_MOST = 300;\nconst WAIT_MS = 60 * 60 * 1000;\nrows.take(200);\nlist.slice(0, 15);\nnow.toISOString().slice(0, 7);\nrows.take(POOL_MOST);';
    expect([...sample.matchAll(NAMED)].map((match) => match[1])).toEqual(['POOL_MOST', 'WAIT_MS']);
    expect([...sample.matchAll(BARE)].map((match) => match[1])).toEqual(['take(200)', 'slice(0, 15)']);
  });
});
