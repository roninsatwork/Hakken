import path from 'path';
import { describe, expect, test } from 'vitest';
import { readRepoFile, relativePath, repoRoot, walkFiles } from './test/driftUtils';

/**
 * A Google Analytics screen never asks Google (docs/plans/active/ga-stored-figures-plan.md
 * SF1; Anthony, 2026-10-14: "calling Google won't scale because of rate
 * limits"). Every figure a screen draws is read from what each collection
 * stores; the only ask left is Live, Google's realtime figures. Until 18
 * December 2026 an event's page asked for its funnel when it opened, and
 * custom dates' lists were asked when someone typed them. Anthony that day:
 * Live, "we need to keep this"; custom dates, "lets remove this from this
 * section for now"; the funnel, "move to overnight". A screen that starts
 * asking again, whether by an action called from a screen or a public action
 * in the live module, fails here.
 */

const SCREENS = path.join(repoRoot, 'src/app/(dashboard)/app/analytics');
const EXTENSIONS = new Set(['.ts', '.tsx']);

/** The one action a Google Analytics screen may call: Live's realtime figures. */
const ALLOWED_ACTIONS = new Set(['googleAnalyticsRealtime.askGoogleAnalyticsRealtime']);

/**
 * Where a read may take a list kept with the funnels: the event funnel's, the module that reads it, and Conversions'
 * "What people did before converting", which reads each action's funnel the night's run kept (ga-conversions-visitors-plan.md CV4).
 */
const LIVE_READERS = new Set(['convex/googleAnalyticsEventReads.ts', 'convex/googleAnalyticsRows.ts', 'convex/googleAnalyticsConversionReads.ts']);

const screenFiles = () => walkFiles(SCREENS, EXTENSIONS).filter((file) => !/\.test\.tsx?$/.test(file));

describe('no Google Analytics screen asks Google (SF1)', () => {
  test('a screen calls no action but Live', () => {
    const called = screenFiles().flatMap((file) => {
      const text = readRepoFile(relativePath(file));
      return [...text.matchAll(/useAction\(\s*api\.(\w+)\.(\w+)/g)].map((match) => ({ file: relativePath(file), action: `${match[1]}.${match[2]}` }));
    });
    expect(called.length).toBeGreaterThan(0);
    expect(called.filter((call) => !ALLOWED_ACTIONS.has(call.action))).toEqual([]);
  });

  test('the live module has no action a screen could call', () => {
    const text = readRepoFile('convex/googleAnalyticsLive.ts');
    const actions = [...text.matchAll(/export const (\w+)\s*=\s*(?:tenant|module)Action\(/g)].map((match) => match[1]);
    expect(actions).toEqual([]);
  });

  test('no read falls back to a list asked live, but the event funnel', () => {
    const readers = walkFiles(path.join(repoRoot, 'convex'), EXTENSIONS)
      .filter((file) => /googleAnalytics\w*\.ts$/.test(file) && !file.endsWith('.test.ts'))
      .map((file) => relativePath(file))
      .filter((file) => readRepoFile(file).includes('readLive('));
    expect(readers.filter((file) => !LIVE_READERS.has(file))).toEqual([]);
    const eventReads = readRepoFile('convex/googleAnalyticsEventReads.ts');
    expect([...eventReads.matchAll(/readLive\(([^)]*)\)/g)].map((match) => match[1].includes('funnelAsk('))).toEqual([true]);
    // Conversions reads only funnels, and only those the night's run keeps: 12 months, every device.
    const conversionReads = readRepoFile('convex/googleAnalyticsConversionReads.ts');
    expect([...conversionReads.matchAll(/readLive\(([^)]*)\)/g)].map((match) => match[1].includes('funnelAsk(') && match[1].includes('"365"'))).toEqual([true]);
  });
});
