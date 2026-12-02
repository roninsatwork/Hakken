import fs from 'fs';
import path from 'path';
import { describe, expect, test } from 'vitest';
import { CHART_STRENGTH } from './ui/components/charts/chartPalette';
import { relativePath, repoRoot, walkFiles } from './test/driftUtils';

/**
 * Every client chart is as bright as the next (Anthony, 2 December 2026, of Visibility's charts beside Search Console's and
 * Google Analytics': "we need the app to look the same and consistent across all the pages on the user front-end. yes we
 * can have different charts but the brightness needs to be similar"). Visibility's bands were painted at 35% and its lone
 * lines sat on a 45% wash, each a number of its own, so its charts read brown and grey beside the others. A chart takes
 * how strongly it paints from `CHART_STRENGTH` (`chartPalette.ts`), never a number written into the chart.
 */
const CLIENT_CHART_FOLDERS = [
  path.join(repoRoot, 'src', 'app', '(dashboard)', 'app'),
  path.join(repoRoot, 'src', 'ui', 'components', 'screens'),
  path.join(repoRoot, 'src', 'ui', 'components', 'charts'),
];

/**
 * A fill's or a gradient stop's strength written as a number, `fillOpacity={0.35}` or `stopOpacity={0}`; or a palette
 * colour mixed down to a tint, `color-mix(in srgb, ${colour} 20%, transparent)`, as Position bands' grid painted its
 * squares at a fifth of their colour until 2 December 2026.
 */
const WRITTEN_STRENGTH = /\b(?:fillOpacity|stopOpacity)=\{\s*(?:\d*\.\d+|\d+)\s*\}|color-mix\([^)]*\$\{[^}]+\}\s*\d+%/;

/** Words aren't a chart's colour: a caption a shade lighter than its name, inside a map's box, is not what this looks for. */
const isWords = (line: string) => /<text\b/.test(line);

function writtenStrengths(source: string): number[] {
  return source.split('\n').flatMap((line, index) => (WRITTEN_STRENGTH.test(line) && !isWords(line) ? [index + 1] : []));
}

describe('every client chart is painted as brightly as the rest', () => {
  test('no chart writes its own fill strength', () => {
    const files = CLIENT_CHART_FOLDERS
      .flatMap((folder) => walkFiles(folder, new Set(['.tsx'])))
      .filter((file) => !file.endsWith('.test.tsx') && !file.includes(`${path.sep}arcade${path.sep}`));
    expect(files.length).toBeGreaterThan(100);
    const written = files.flatMap((file) => writtenStrengths(fs.readFileSync(file, 'utf8')).map((line) => `${relativePath(file)}:${line}`));
    expect(written).toEqual([]);
  });

  test("a chart's own marks are painted near full, and only what sits behind them is light", () => {
    // Bands are marks: at 35% orange read brown on the dark card.
    expect(CHART_STRENGTH.band).toBeGreaterThanOrEqual(0.8);
    // A wash sits behind its line: at 45% it turned a lone orange line's chart brown, so the line must carry the colour.
    expect(CHART_STRENGTH.wash).toBeLessThanOrEqual(0.25);
    expect(CHART_STRENGTH.washEnd).toBeLessThan(CHART_STRENGTH.wash);
    // A map's palest box still reads as its colour: most of Site structure's boxes sit near it, and at 22% (then 40%) the
    // map was dark navy.
    expect(CHART_STRENGTH.palestBox).toBeGreaterThanOrEqual(0.6);
    expect(CHART_STRENGTH.strongestBox).toBeGreaterThan(CHART_STRENGTH.palestBox);
    expect(CHART_STRENGTH.strongestBox).toBeLessThanOrEqual(1);
  });

  test('the guard finds a written strength, and leaves words and shared strengths alone', () => {
    expect(writtenStrengths('                fillOpacity={0.35}')).toEqual([1]);
    expect(writtenStrengths('<stop offset="0%" stopColor={colour} stopOpacity={0.45} />\n<stop offset="100%" stopOpacity={0} />')).toEqual([1, 2]);
    expect(writtenStrengths('fillOpacity={CHART_STRENGTH.band}')).toEqual([]);
    expect(writtenStrengths('fillOpacity={isPart(row) ? PART_OPACITY : 1}')).toEqual([]);
    expect(writtenStrengths('<text x={x} y={y} fill="currentColor" fillOpacity={0.8}>{caption}</text>')).toEqual([]);
    expect(writtenStrengths('const tint = (colour: string) => `color-mix(in srgb, ${colour} 20%, transparent)`;')).toEqual([1]);
    expect(writtenStrengths('"bg-[color-mix(in_srgb,var(--color-sidebar)_20%,var(--color-background))]",')).toEqual([]);
  });
});
