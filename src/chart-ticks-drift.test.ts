import fs from 'fs';
import path from 'path';
import { describe, expect, test } from 'vitest';
import { repoRoot, relativePath, walkFiles } from './test/driftUtils';

/**
 * A chart's lines are picked in one drop-down, never a row of tick boxes over it (Anthony, 18 December 2026, of a
 * conversion's chart with fifteen channels ticked in two rows: "Too many boxes like this is banned these need to be in a multi
 * select drop down"). Five charts drew their own row. Every one now takes `useSeriesTicks` (`SeriesTicks.tsx`), which puts them
 * in a `TickSelect`.
 *
 * So a file that draws a chart, or a chart's card, never draws a `Checkbox` of its own. A tick box that isn't about a chart's
 * lines, a setting say, goes in a part of its own.
 */

const CHART = /from\s+["'][^"']*(?:\/components\/charts\/|\/ChartCard|\/SearchConsoleChartCard|\/SiteChartCard|\/ChartExplorer|recharts)["'/]/;

const screens = () => walkFiles(path.join(repoRoot, 'src'), new Set(['.tsx'])).filter((file) => !file.endsWith('.test.tsx'));

export const drawsItsOwnTicks = (source: string) => (CHART.test(source) || /from\s+["']\.\/(?:ChartCard|ChartExplorer)["']/.test(source)) && /<Checkbox\b/.test(source);

describe('a chart\'s lines are picked in a drop-down', () => {
  test('no chart draws a row of tick boxes of its own', () => {
    const files = screens();
    expect(files.length).toBeGreaterThan(500);
    const faults = files.filter((file) => drawsItsOwnTicks(fs.readFileSync(file, 'utf8'))).map(relativePath);
    expect(faults, 'Use useSeriesTicks (src/ui/components/screens/SeriesTicks.tsx): its menu goes in the card\'s controls.').toEqual([]);
  });

  test('the old row is caught, and a drop-down is not', () => {
    const card = 'import { ChartCard } from "./ChartCard";\nimport { Checkbox } from "./Checkbox";\n';
    expect(drawsItsOwnTicks(`${card}{lines.map((line) => <Checkbox key={line.key} label={line.name} />)}`)).toBe(true);
    expect(drawsItsOwnTicks('import { ChartCard } from "./ChartCard";\nconst { menu } = useSeriesTicks(lines);')).toBe(false);
    expect(drawsItsOwnTicks('import { Checkbox } from "./Checkbox";\n<Checkbox label="Send me the report" />')).toBe(false);
  });
});
