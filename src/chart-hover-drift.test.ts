import fs from 'fs';
import path from 'path';
import { describe, expect, test } from 'vitest';
import { repoRoot, relativePath, walkFiles } from './test/driftUtils';

/**
 * Every chart has a hover (Anthony, 2026-11-23: "i want hovers on all charts"; 2026-12-06: "every chart needs a hover").
 *
 * The first ask was met on the screens built that night, but the hand-drawn parts took their hover as a choice
 * (`Sparkline`'s `hover`, `ScrollPages`' `readout`, `ChannelMap`'s `cellTooltips`) and the Dashboard, built two days
 * before, never made it. Its AI squares showed only the browser's grey label, its scroll shapes and small lines nothing.
 * Twelve charts across the app were found the same way on 6 December 2026. So:
 *
 * - every Recharts chart draws Recharts' `Tooltip` (the app's `ChartTooltip` inside it);
 * - every chart drawn by hand, an `<svg role="img">` or a part wrapped in `ChartReveal`, answers the mouse with the app's
 *   readout (`MouseReadout`, `useHoverReadout`) or the app's `Tooltip`;
 * - the kit's chart parts never make their hover optional, so no screen can leave it off.
 *
 * A bar in parts (`Meter` with `parts`) takes `lit` and `bind` by its type, and each part's own test points at it.
 */

const SCREENS = () => walkFiles(path.join(repoRoot, 'src'), new Set(['.tsx'])).filter((file) => !file.endsWith('.test.tsx'));

/** Drawings that aren't charts of figures, each with why. A chart is never added here: give it a hover. */
const NOT_CHARTS: Record<string, string> = {
  'src/ui/components/screens/ChartReveal.tsx': 'the reveal every chart is wrapped in, not a chart',
  'src/ui/components/screens/AssistantLogos.tsx': "the AI assistants' logos",
  'src/ui/components/chat/SpeakingCharacter.tsx': "Ask Hakken's character",
  'src/app/(dashboard)/app/arcade/ronins-run-3d/RouteMap.tsx': "the Arcade game's route",
  'src/app/(dashboard)/admin/_features/wiki/WikiLocalGraph.tsx': "the wiki's links around a page, each a named link",
  'src/app/(dashboard)/admin/_features/wiki/WikiConstellation.tsx': "the wiki's map, which names the page under the pointer itself",
};

const RECHARTS_CHARTS = new Set(['LineChart', 'BarChart', 'AreaChart', 'ComposedChart', 'ScatterChart', 'PieChart', 'RadarChart', 'RadialBarChart', 'FunnelChart', 'Sankey', 'Treemap']);

/** What each name a file binds to Recharts stands for: `import { Tooltip as T } from "recharts"` or `dynamic(() => import("recharts")…module.X)`. */
export function rechartsNames(source: string): Map<string, string> {
  const names = new Map<string, string>();
  for (const block of source.matchAll(/import\s*\{([^}]*)\}\s*from\s*["']recharts["']/g)) {
    for (const part of block[1].split(',')) {
      const [original, alias] = part.trim().split(/\s+as\s+/);
      if (original) names.set((alias ?? original).trim(), original.trim());
    }
  }
  for (const lazy of source.matchAll(/const\s+(\w+)\s*=\s*dynamic\(\s*\(\)\s*=>\s*import\(\s*["']recharts["']\s*\)\s*\.then\(\s*\(?(\w+)\)?\s*=>\s*\2\.(\w+)\s*\)/g)) {
    names.set(lazy[1], lazy[3]);
  }
  return names;
}

/** A file's Recharts charts drawn without Recharts' tooltip: the chart names it renders, or none. */
export function rechartsWithoutTooltip(source: string): string[] {
  const names = rechartsNames(source);
  const drawn = [...names].filter(([local, original]) => RECHARTS_CHARTS.has(original) && new RegExp(`<${local}\\b`).test(source)).map(([, original]) => original);
  if (drawn.length === 0) return [];
  const tooltip = [...names].some(([local, original]) => original === 'Tooltip' && new RegExp(`<${local}\\b`).test(source));
  return tooltip || /\bMouseReadout\b/.test(source) ? [] : drawn;
}

/** A chart drawn by hand: an `<svg>` a screen reader reads as a picture, or a part revealed as a chart. */
export function drawsByHand(source: string): boolean {
  return /<svg\b[^>]*\brole="img"/.test(source) || /<ChartReveal\b/.test(source);
}

/**
 * The app's hovers: its readout beside the mouse, a hand-drawn bar's readout, the readout's panel drawn by a part's own
 * follower (`HundredGrid`, `HundredStrips`), its tooltip, or Recharts' tooltip.
 */
export function answersTheMouse(source: string): boolean {
  if (/\bMouseReadout\b|\buseHoverReadout\b|<HoverArea\b|<ChartTooltipSurface\b|<Tooltip\b|<ChartReadoutTooltip\b/.test(source)) return true;
  return [...rechartsNames(source)].some(([local, original]) => original === 'Tooltip' && new RegExp(`<${local}\\b`).test(source));
}

/**
 * A kit chart part's hover left to a choice: an optional prop named for a hover. Two parts take a fuller readout in
 * place of one they always show, and keep it optional: `SiteCharts`' charts and `PageFlowChart`, whose `hover` words
 * are required beside it.
 */
const FULLER_READOUT = new Set(['src/ui/components/charts/SiteCharts.tsx', 'src/ui/components/screens/PageFlowChart.tsx']);
export function optionalHover(source: string): string[] {
  return [...source.matchAll(/^\s+(hover|hovers|readout|cellTooltips|tooltip|tooltips)\?:/gm)].map((match) => match[1]);
}

describe('every chart has a hover', () => {
  test('every Recharts chart draws its tooltip', () => {
    const screens = SCREENS();
    expect(screens.length).toBeGreaterThan(100);
    const bare = screens.flatMap((file) => {
      const missing = rechartsWithoutTooltip(fs.readFileSync(file, 'utf8'));
      return missing.length > 0 ? [`${relativePath(file)}: ${missing.join(', ')}`] : [];
    });
    expect(bare).toEqual([]);
  });

  test('every chart drawn by hand answers the mouse with the app\'s readout or tooltip', () => {
    const silent = SCREENS()
      .map((file) => ({ file: relativePath(file), source: fs.readFileSync(file, 'utf8') }))
      .filter(({ file, source }) => !(file in NOT_CHARTS) && drawsByHand(source) && !answersTheMouse(source))
      .map(({ file }) => file);
    expect(silent).toEqual([]);
  });

  test('no kit chart part leaves its hover to a choice', () => {
    const kit = SCREENS().filter((file) => /src\/ui\/components\/(screens|charts)\//.test(relativePath(file)));
    const optional = kit
      .map((file) => ({ file: relativePath(file), source: fs.readFileSync(file, 'utf8') }))
      .filter(({ file, source }) => !FULLER_READOUT.has(file) && drawsByHand(source))
      .flatMap(({ file, source }) => optionalHover(source).map((prop) => `${file}: ${prop}?`));
    expect(optional).toEqual([]);
  });

  test('the parts the Dashboard left without a hover take it by their type', () => {
    const read = (file: string) => fs.readFileSync(path.join(repoRoot, file), 'utf8');
    expect(read('src/ui/components/screens/Sparkline.tsx')).toMatch(/^\s+hover: \{/m);
    expect(read('src/ui/components/screens/DayBars.tsx')).toMatch(/^\s+hover: \{/m);
    expect(read('src/ui/components/screens/ScrollPages.tsx')).toMatch(/^\s+readout: ReadonlyArray/m);
    expect(read('src/ui/components/screens/Ring.tsx')).toMatch(/^\s+readout: \{/m);
    expect(read('src/ui/components/screens/ChannelMap.tsx')).not.toMatch(/cellTooltips/);
    expect(read('src/ui/components/screens/Meter.tsx')).toMatch(/^\s+bind: \(key: string\)/m);
  });

  test('every drawing left out is still there, so the list only shrinks', () => {
    for (const file of Object.keys(NOT_CHARTS)) expect(fs.existsSync(path.join(repoRoot, file)), file).toBe(true);
  });

  test('the guard finds a chart without a hover, written each way', () => {
    expect(rechartsWithoutTooltip('import { BarChart, Bar } from "recharts";\n<BarChart data={rows}><Bar dataKey="x" /></BarChart>')).toEqual(['BarChart']);
    expect(rechartsWithoutTooltip('import { BarChart, Tooltip } from "recharts";\n<BarChart><Tooltip content={<ChartTooltip />} /></BarChart>')).toEqual([]);
    expect(rechartsWithoutTooltip('import { LineChart, Tooltip as RechartsTooltip } from "recharts";\n<LineChart><RechartsTooltip /></LineChart>')).toEqual([]);
    const lazy = 'const AreaChart = dynamic(() => import("recharts").then((module) => module.AreaChart));\n';
    expect(rechartsWithoutTooltip(`${lazy}<AreaChart />`)).toEqual(['AreaChart']);
    expect(rechartsWithoutTooltip(`${lazy}const Tip = dynamic(() => import("recharts").then((module) => module.Tooltip));\n<AreaChart><Tip /></AreaChart>`)).toEqual([]);
    expect(rechartsWithoutTooltip('import { LineChart } from "lucide-react";\n<LineChart className="h-5 w-5" />')).toEqual([]);
    expect(drawsByHand('<svg role="img" aria-label={label} width={w}>')).toBe(true);
    expect(drawsByHand('<ChartReveal replay={key} motion="fade">')).toBe(true);
    expect(drawsByHand('<svg viewBox="0 0 24 24" aria-hidden="true">')).toBe(false);
    expect(answersTheMouse('<ChartReveal><svg role="img" /></ChartReveal>')).toBe(false);
    expect(answersTheMouse('<MouseReadout area={area}>{pointed ? readout : null}</MouseReadout>')).toBe(true);
    expect(optionalHover('  label: string;\n  hover?: { days: readonly string[] };\n')).toEqual(['hover']);
    expect(optionalHover('  hover: string;\n  cellTooltips?: boolean;\n')).toEqual(['cellTooltips']);
  });
});
