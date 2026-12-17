import fs from 'fs';
import path from 'path';
import { describe, expect, test } from 'vitest';
import { readRepoFile, relativePath, repoRoot, walkFiles } from './test/driftUtils';

/**
 * Client pages wear the new look, Way 4 (Anthony, 17 December 2026: "im loving way 4", then of its parts "anywhere they
 * are used they are updated immediately", and of round shapes "Square them"). Corners are square, a block has no box
 * behind it, and nothing is blurred behind glass. Thin lines split the page; only what floats over it, an open menu or a
 * pop-up, gets a fill and a shadow (docs/design-system/README.md).
 *
 * This fails a client page, or a shared part a client page draws, that brings back:
 * - a round corner or a round shape (`rounded`, `rounded-full`, `rounded-[12px]`, `sm:rounded-lg`);
 * - a blur, behind glass or as a glow (`backdrop-blur-md`, `blur-[150px]`);
 * - a see-through box behind a block (`bg-card/40`, `bg-sidebar/40`).
 *
 * What was left the day it came in is frozen in scripts/new-look-allowlist.json: a chart's own marks (a dot on a line, a
 * colour key), the dim behind a pop-up, and parts only admin pages draw. That list may shrink, never grow. Each file's
 * count must match its entry, so a fix lowers the entry in the same change.
 */
const ALLOWLIST = 'scripts/new-look-allowlist.json';

const CLIENT_FOLDERS = [
  path.join(repoRoot, 'src', 'app', '(dashboard)', 'app'),
  // The admin pages took the new look on 17 December 2026 (Anthony: "apply the design system to the admin section all
  // of it"; docs/plans/active/admin-new-look-plan-2026-12-17.md).
  path.join(repoRoot, 'src', 'app', '(dashboard)', 'admin'),
  path.join(repoRoot, 'src', 'app', '(dashboard)', '_features'),
  path.join(repoRoot, 'src', 'ui', 'components'),
  // Toasts, which every client sees on every page.
  path.join(repoRoot, 'src', 'context'),
];

/** The pages around every client page, such as the error page, which sit beside the admin folder rather than in one. */
const DASHBOARD_ROOT = path.join(repoRoot, 'src', 'app', '(dashboard)');

/**
 * The public website keeps its own look until it's redone (AGENTS.md). The admin flow editor took the new look with
 * the admin pages on 17 December 2026, so it's checked too.
 */
const LEFT_OUT = [
  `${path.sep}ui${path.sep}components${path.sep}public${path.sep}`,
];

/** A class, on its own or after a variant such as `sm:` or `hover:`. */
const CLASS_START = String.raw`(?:^|(?<=[\s"'\`{(]))(?:[a-z0-9-]+:)*`;
const CLASS_END = String.raw`(?=$|[\s"'\`)}])`;
const OLD_LOOK = new RegExp(
  CLASS_START +
    String.raw`(?:rounded(?!-none)(?:-[a-z0-9]+)*(?:-\[[^\]\s]+\])?|backdrop-blur(?:-[a-z0-9]+|-\[[^\]\s]+\])?|blur-(?:sm|md|lg|xl|2xl|3xl|\[[^\]\s]+\])|bg-card(?:\/(?:\d+|\[[^\]\s]+\]))?|bg-sidebar\/(?:\d+|\[[^\]\s]+\]))` +
    CLASS_END,
  'g',
);

/** Comment lines are words about the look, not the look. */
const isComment = (line: string) => /^\s*(?:\*|\/\/|\/\*|\{\s*\/\*)/.test(line);

/** A comment at the end of a line too, but not the `//` in an address. */
const withoutEndComment = (line: string) => line.replace(/(?<!:)\/\/.*$/, '');

/**
 * Parts that float over the page may have a solid fill, as an open menu and a pop-up do (docs/design-system/README.md).
 * These are them, and the hollow chart mark a chart draws. A solid card fill anywhere else is caught.
 */
const FLOATS_OVER_THE_PAGE: Record<string, string> = {
  'src/ui/components/charts/ChartTooltip.tsx': "a chart's hover readout",
  'src/ui/components/charts/GoogleUpdateMarkers.tsx': "a Google update's hover",
  'src/ui/components/screens/Tooltip.tsx': 'a hover label',
  'src/ui/components/screens/Figure.tsx': "what a figure's (i) opens",
  'src/ui/components/screens/HakkenSees.tsx': "the eye's panel and its pointer",
  'src/ui/components/screens/ShiftLines.tsx': "a hollow mark on the chart, drawn with the page's own colour inside",
};

/** A solid card fill, with or without a state in front, such as `hover:bg-card`. */
const isSolidCard = (hit: string) => /(?:^|:)bg-card$/.test(hit);

export function oldLookIn(source: string): string[] {
  return source
    .split('\n')
    .flatMap((line) => (isComment(line) ? [] : [...withoutEndComment(line).matchAll(OLD_LOOK)].map((match) => match[0])));
}

function clientFiles(): string[] {
  const rootFiles = fs
    .readdirSync(DASHBOARD_ROOT, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.tsx'))
    .map((entry) => path.join(DASHBOARD_ROOT, entry.name));
  return CLIENT_FOLDERS
    .flatMap((folder) => walkFiles(folder, new Set(['.tsx'])))
    .concat(rootFiles)
    .filter((file) => !file.endsWith('.test.tsx') && !LEFT_OUT.some((part) => file.includes(part)));
}

describe('client and admin pages wear the new look', () => {
  test('no client or admin page brings back round corners, blur or a card fill', () => {
    const files = clientFiles();
    expect(files.length, 'no client files were found, so this checks nothing').toBeGreaterThan(500);
    const allowed = (JSON.parse(readRepoFile(ALLOWLIST)) as { files: Record<string, number> }).files;

    const found = new Map<string, string[]>();
    for (const file of files) {
      const floats = relativePath(file) in FLOATS_OVER_THE_PAGE;
      const hits = oldLookIn(fs.readFileSync(file, 'utf8')).filter((hit) => !(floats && isSolidCard(hit)));
      if (hits.length > 0) found.set(relativePath(file), hits);
    }

    const over = [...found.entries()]
      .filter(([file, hits]) => hits.length > (allowed[file] ?? 0))
      .map(([file, hits]) => `  ${file}: ${hits.length} (allowed ${allowed[file] ?? 0}): ${[...new Set(hits)].join(', ')}`);
    expect(over, `Square it, take the blur off, or draw a thin line instead of a box (docs/design-system/README.md):\n${over.join('\n')}`).toEqual([]);

    const slack = Object.entries(allowed)
      .filter(([file, count]) => (found.get(file)?.length ?? 0) < count)
      .map(([file, count]) => `  ${file}: ${found.get(file)?.length ?? 0} now, entry says ${count}`);
    expect(slack, `Fewer left than ${ALLOWLIST} allows. Lower or remove these entries:\n${slack.join('\n')}`).toEqual([]);
  });

  test('the guard finds the old look and leaves the new one alone', () => {
    expect(oldLookIn('<div className="rounded-full border px-2.5 py-1">')).toEqual(['rounded-full']);
    expect(oldLookIn('className="h-[46px] rounded-[12px] sm:rounded-lg rounded"')).toEqual(['rounded-[12px]', 'sm:rounded-lg', 'rounded']);
    expect(oldLookIn('"bg-sidebar/40 p-5 shadow-xl backdrop-blur-3xl"')).toEqual(['bg-sidebar/40', 'backdrop-blur-3xl']);
    expect(oldLookIn('`w-[40vw] bg-brand/5 blur-[150px] bg-card/40`')).toEqual(['blur-[150px]', 'bg-card/40']);
    expect(oldLookIn('className="rounded-none border border-line bg-sidebar bg-brand/10 hover:bg-foreground/5"')).toEqual([]);
    expect(oldLookIn('/** "About 1 in 390", rounded as the summary\'s box rounds it. */')).toEqual([]);
    expect(oldLookIn('const minutes = Math.round(words / 200); // rounded up')).toEqual([]);
    expect(oldLookIn('<img src="https://example.com/a.png" className="rounded-full" />')).toEqual(['rounded-full']);
    // A solid card fill is caught too, and a darker or lighter name that only starts the same isn't.
    expect(oldLookIn('className="border border-line bg-card p-5 hover:bg-card"')).toEqual(['bg-card', 'hover:bg-card']);
    expect(oldLookIn('className="bg-card-strong bg-cardinal"')).toEqual([]);
    expect(isSolidCard('hover:bg-card')).toBe(true);
    expect(isSolidCard('bg-card/40')).toBe(false);
  });
});

/**
 * Each mark he made on the "Seven tables made lean" boards is built once, in the shared part, so every client page wears
 * it (Anthony, 17 December 2026: "i ask for things and they are not rolled out everywhere only in one place", then "we
 * need consistency which is the whole point of the design system"). These fail a client page that steps round the part
 * (docs/plans/active/design-system-every-page-plan-2026-12-17.md, step 10).
 */
const clientScreens = () => walkFiles(path.join(repoRoot, 'src', 'app', '(dashboard)', 'app'), new Set(['.tsx']))
  .filter((file) => !file.endsWith('.test.tsx'))
  .map((file) => ({ file: relativePath(file), text: fs.readFileSync(file, 'utf8') }));

describe("the reference boards' marks on every client page", () => {
  test('a view is chosen from a drop-down, never a row of buttons', () => {
    // "we dont do switches in charts or tables - we do drop downs" (1 December 2026), built everywhere on 17 December.
    const found = clientScreens().filter(({ text }) => /<SegmentedChoice\b/.test(text)).map(({ file }) => file);
    expect(found).toEqual([]);
  });

  test('a list with headings is a table, with its search box above it', () => {
    // A `CompactList` with headings draws as `DataTable` once it's told what its search looks through (`searchText`).
    const found: string[] = [];
    for (const { file, text } of clientScreens()) {
      for (const match of text.matchAll(/<CompactList\b[\s\S]*?\n\s*\/>/g)) {
        if (/\bheader:/.test(match[0]) && !/\bsearchText=/.test(match[0])) found.push(file);
      }
    }
    expect(found).toEqual([]);
  });

  test("a page's parts are 36px apart", () => {
    // "Parts are 36px apart" on every reference board: a page's own stack is gap-9, never the old gap-6.
    const found = clientScreens()
      .filter(({ file, text }) => (/(page|Screen)\.tsx$/.test(file) && /\n {2}return \(\n\s*<div className="flex flex-col gap-6\b/.test(text)) || /flex flex-col gap-6 pb-8/.test(text))
      .map(({ file }) => file);
    expect(found).toEqual([]);
  });

  test('every chart outside a section starts with its numbered bar, and every figure keeps its meaning in the (i)', () => {
    const chart = readRepoFile('src/ui/components/screens/ChartCard.tsx');
    expect(chart).toMatch(/<SectionBar title=\{title\}/);
    const figure = readRepoFile('src/ui/components/screens/Figure.tsx');
    expect(figure).toMatch(/function meaningLine/);
    expect(figure).toMatch(/data-figure-about/);
  });
});
