import '@testing-library/jest-dom';
import { cleanup, configure } from '@testing-library/react';
import { vi } from 'vitest';
import { SCREEN_WAIT_MS } from './src/test/realTime';
import { clearTimersAfterEachTest } from './src/test/testTimers';
import { judgeTable } from './src/test/tableRule';
import { judgeFigure } from './src/test/figureRule';
import { judgeDatedChart } from './src/test/chartUpdatesRule';

// One wait for everything on screen (AGENTS.md, "Tests that never flake").
configure({ asyncUtilTimeout: SCREEN_WAIT_MS });
// And no timer a test's screens set outlives the test.
clearTimersAfterEachTest(cleanup);
// And no cluttered table: one with more than the name and five more columns fails the test that draws it (AGENTS.md, "Tables are lean").
globalThis.__hakkenTableDrawn = (shape) => judgeTable(shape);
// And under a figure's number only its move, and its name on one line: the rest goes in its (i) (docs/design-system/components/Figure).
globalThis.__hakkenFigureDrawn = (shape) => judgeFigure(shape);
// And no chart over time without its Google updates drop-down (google-update-lengths-plan-2026-12-19.md).
globalThis.__hakkenChartDrawn = (chart) => judgeDatedChart(chart);

vi.mock('convex/react', () => ({
  useQuery: vi.fn(() => []), // Default to empty array, overridden per test
  useMutation: vi.fn(() => vi.fn()),
  useAction: vi.fn(() => vi.fn()),
  useConvexAuth: vi.fn(() => ({ isAuthenticated: true, isLoading: false })),
  usePaginatedQuery: vi.fn(() => ({ results: [], status: "Exhausted", loadMore: vi.fn() })),
}));
