import fs from 'fs';
import path from 'path';
import { describe, expect, test } from 'vitest';
import { relativePath, repoRoot, walkFiles } from './test/driftUtils';

/**
 * Every chart over time has its Google updates drop-down (google-update-lengths-plan-2026-12-19.md; Anthony, 19 December 2026:
 * "this will apply to all charts over time anywhere in the app outside of hero boxes"). A chart drawn in a test with none
 * fails there (`src/test/chartUpdatesRule.ts`). This holds the rest: which charts are let off as drawn from a check about
 * once a month ("leave it off for thise charts"), named one by one, and that a page drawing with Recharts itself puts its
 * chart in `DatedChart`.
 */

const posix = (file: string) => file.split(path.sep).join('/');
const screens = walkFiles(path.join(repoRoot, 'src'), new Set(['.ts', '.tsx']))
  .map((file) => posix(relativePath(file)))
  .filter((file) => !/\.test\.tsx?$/.test(file));
const textOf = (file: string) => fs.readFileSync(path.join(repoRoot, file), 'utf8');

/** The charts drawn from a check now and then: what each is, and why it has no figure for each day. */
const FROM_CHECKS: Readonly<Record<string, string>> = {
  'src/app/(dashboard)/app/sites/_components/SiteChartCard.tsx': 'Visibility, Local, Reviews and Generative Search: every chart in this card is from a monthly check',
  'src/app/(dashboard)/app/sites/[siteId]/keywords/new-lost/page.tsx': "Visibility's New and lost, check by check",
  'src/app/(dashboard)/app/_dashboard/DashboardVisibility.tsx': 'You and your tracked websites on Google, from the same checks',
  'src/app/(dashboard)/app/keyword-research/[lookupId]/page.tsx': 'How often the whole country searches a keyword, bought a month at a time',
  'src/app/(dashboard)/app/insights/_components/maps/MapParts.tsx': "Topical Maps: a map's cover and places, checked once a month, and the months its plan has to come",
  'src/ui/components/chat/AnswerChart.tsx': "A Visibility or Generative Search chart redrawn under an answer",
};

/** Pages that draw with Recharts themselves and hold no chart over time. */
const NOT_OVER_TIME = new Set([
  'src/app/(dashboard)/admin/_components/PlanDistributionChart.tsx',
]);

describe('the Google updates drop-down on every chart over time', () => {
  test('only the charts named here are let off as drawn from checks', () => {
    const letOff = screens.filter((file) => !file.startsWith('src/ui/components/charts/') && !file.startsWith('src/test/') && /updates="checks"|\? "checks"/.test(textOf(file)));
    expect(letOff.sort(), 'A chart with a figure for each day takes `updates`. One drawn from a monthly check is named in FROM_CHECKS, with why').toEqual(Object.keys(FROM_CHECKS).sort());
  });

  test('a page that draws with Recharts itself puts its chart in DatedChart', () => {
    const drawn = screens.filter((file) => !file.startsWith('src/ui/components/charts/') && /(from |import\()["']recharts["']/.test(textOf(file)));
    expect(drawn.length).toBeGreaterThan(4);
    const without = drawn.filter((file) => !NOT_OVER_TIME.has(file) && !textOf(file).includes('<DatedChart'));
    expect(without, 'Put a chart over time in DatedChart (src/ui/components/charts/DatedChart.tsx)').toEqual([]);
  });

  test('a hero box\'s small bars never have one', () => {
    const bars = screens.find((file) => file.endsWith('/DayBars.tsx'))!;
    expect(textOf(bars)).not.toMatch(/ChartUpdates|useGoogleUpdates/);
  });
});
