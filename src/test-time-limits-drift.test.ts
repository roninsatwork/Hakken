import { existsSync, readFileSync, readdirSync } from 'fs'
import { join , matchesGlob } from 'path'
import { describe, expect, test } from 'vitest'
import { repoRoot } from './test/driftUtils'

/**
 * No test sets its own time limit (AGENTS.md, "Test time limits").
 *
 * There is one, in `vitest.config.ts`: three minutes, here and on GitHub, where
 * it only catches a hang. A limit given to one test overrides
 * it on GitHub too — which is how a 15-second limit failed a push on
 * 2026-09-28, the fifth CI run in a week to fail on a clock alone. Speed is
 * judged here instead, test by test on its own (`scripts/check-test-speed.mjs`).
 *
 * Read as source: `}, 15_000);` closing a test or a hook, or a test given
 * `{ timeout: … }`. Waiting up to a time for something on screen
 * (`findByText(…, {}, { timeout })`) is a different thing and is not matched.
 *
 * Nor does a test wait on scheduled functions with convex-test's own
 * `finishAllScheduledFunctions`: it gives up after ten thousand turns of the
 * fake clock, a count standing in for a clock, and a function whose module is
 * loaded cold under a busy full run takes longer — the Content gap test failed
 * that way on 2026-10-04 and passed alone. `finishScheduled`
 * (`src/test/finishScheduled.ts`) waits by real time instead.
 *
 * And no test waits any other way that a busy run outlasts (AGENTS.md, "Tests
 * that never flake"; Anthony, 2026-10-05: "i don't want timeouts and flakes
 * ever again"): no loop moving the fake clock a counted number of times; no
 * moving it once and hoping the work got there (`whileMovingClock` in
 * `src/test/realTime.ts` waits for the work itself); no deadline read from a
 * clock fake timers replace, which in Vitest 4 is every clock; no sleep long
 * enough to be waiting for something; and every wait on screen the one
 * default, set in `vitest.setup.ts`.
 */

/** Files allowed a limit of their own, and why. May shrink, never grow. */
const ALLOWED = new Map([
  ['convex/sitesLoad.test.ts', 'The Sites speed test: about three minutes over 50,000 keywords by design, and it runs only here, never on GitHub.'],
])

/** A test's or hook's closing brace, at the start of its line, handed a number or a timeout constant. */
const CLOSING_LIMIT = /^[ \t]*\}[ \t]*,\s*(?:[1-9][\d_]{3,}|[A-Z][A-Z0-9_]*(?:TIMEOUT|_MS)[A-Z0-9_]*)\s*,?\s*\)\s*;/gm
/** A test, suite or hook given its options, a timeout among them. */
const OPTION_LIMIT = /\b(?:it|test|describe|bench)(?:\.[a-zA-Z]+)*\(\s*(['"`])(?:(?!\1)[^\n])*\1\s*,\s*\{[^}]*\btimeout\s*:/g
/** The limit changed from inside a test file. */
const CONFIG_LIMIT = /vi\.setConfig\(\s*\{[^}]*(?:testTimeout|hookTimeout)/g
/** convex-test's own wait on scheduled functions, bounded by a count of clock turns. */
const TURN_COUNTED_WAIT = /\.finishAllScheduledFunctions\s*\(/g

/** Moving the fake clock, or draining scheduled functions. */
const CLOCK_MOVE = /\bvi\.(?:advanceTimers\w*|runAllTimers\w*|runOnlyPendingTimers\w*)\s*\(|\.finishInProgressScheduledFunctions\s*\(/
/** Moves that only wait for work to reach a timer: `whileMovingClock` waits for the work itself. */
const CLOCK_PUMP = /\bvi\.(?:advanceTimersToNextTimer(?:Async)?|runAllTimersAsync|runOnlyPendingTimers(?:Async)?)\s*\(/g
/** A real clock read, which fake timers replace too (Vitest 4). */
const CLOCK_READ = /\bprocess\.hrtime\b|\bperformance\.now\s*\(/g
/** A real sleep: `new Promise((r) => setTimeout(r, N))`. */
const REAL_SLEEP = /new Promise\s*\(\s*\(?\s*(\w+)\s*\)?\s*=>\s*\{?\s*setTimeout\s*\(\s*\1\s*,\s*([\d_]+)\s*\)/g
/** "Today" or a day before it, worked out from the real clock: `new Date()` or `Date.now()` sliced to a day. */
const TODAY_FROM_CLOCK = /new Date\(\s*(?:\)|Date\.now\(\)|now\b)[^\n]*\.toISOString\(\)\.slice\(0,\s*10\)/g
/** A test that fixes the clock, so "today" cannot change under it. */
const CLOCK_FIXED = /\buseMiddayUtc\s*\(|\bsetSystemTime\s*\(|\buseFakeTimers\s*\(/
/** A day written into a test: "2026-09-23". */
const DAY_WRITTEN = /["'`]20\d\d-\d\d-\d\d/
/** The pretend clock started on the real date. */
const CLOCK_ON_TODAY = /\bvi\.useFakeTimers\(\s*\)/
/** A test, or a shared fixture, whose website's figures end on a written day. */
const NEWEST_WRITTEN = /\bnewestDay:\s*["'`]20\d\d-\d\d-\d\d["'`]/
/** A day fixed for a test: the helpers, or the pretend clock set to one. */
const DAY_FIXED = /\buse(?:ScreenDay|FixedDay|MiddayUtc)\s*\(|\bsetSystemTime\s*\(/
/** Rows saved through the test database. */
const ROWS_SAVED = /\bctx\.db\.(?:insert|patch|replace)\s*\(|\.mutation\s*\(/
/** A collection run opened some time back on the real clock: `openCycle(t, company, Date.now() - …)`. */
const RUN_BACK_ON_CLOCK = /\bopenCycle\s*\(/g
/** A moment fixed for runs hours apart: the collection tests' own helper, or the pretend clock set to one. */
const MOMENT_FIXED = /\batMidPeriod\s*\(|\buseFixedDay\s*\(|\bsetSystemTime\s*\(/

/** A wait on screen given its own limit, or Vitest's own wait, which no default reaches. */
const SCREEN_WAIT = /\b(?:find(?:All)?By\w+|waitFor(?:ElementToBeRemoved)?)\s*\(/g

/** The text of a loop's body: from its header's closing parenthesis, a braced block or one statement. */
function loopBodies(source: string): Array<{ at: number; body: string }> {
  const bodies: Array<{ at: number; body: string }> = []
  for (const match of source.matchAll(/\b(?:for|while)\s*\(/g)) {
    let index = (match.index ?? 0) + match[0].length
    let depth = 1
    while (index < source.length && depth > 0) {
      if (source[index] === '(') depth += 1
      else if (source[index] === ')') depth -= 1
      index += 1
    }
    const header = source.slice(match.index, index)
    while (/\s/.test(source[index] ?? '')) index += 1
    let end = index
    if (source[index] === '{') {
      let braces = 0
      for (; end < source.length; end += 1) {
        if (source[end] === '{') braces += 1
        else if (source[end] === '}' && --braces === 0) break
      }
    } else {
      end = source.indexOf(';', index)
    }
    bodies.push({ at: match.index ?? 0, body: header + source.slice(index, end + 1) })
  }
  return bodies
}

/** The call's own arguments, from its opening parenthesis to the one that closes it. */
function callArguments(source: string, open: number): string {
  let depth = 0
  for (let index = open; index < source.length; index += 1) {
    if (source[index] === '(') depth += 1
    else if (source[index] === ')' && --depth === 0) return source.slice(open, index + 1)
  }
  return source.slice(open)
}

function testFiles(dir: string): string[] {
  return readdirSync(join(repoRoot, dir), { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.test\.(?:ts|tsx|js|mjs)$/.test(file) && !file.includes('node_modules') && !file.includes('_generated'))
    .map((file) => `${dir}/${file}`)
}

describe('test time limits', () => {
  const files = ['convex', 'src', 'scripts', 'services'].flatMap(testFiles).filter((file) => file !== 'src/test-time-limits-drift.test.ts')

  test('the guard read the suite', () => {
    // A rule that reads nothing passes exactly as happily as one that works.
    expect(files.length).toBeGreaterThan(500)
  })

  test('no test sets a time limit of its own', () => {
    const offenders = files.flatMap((file) => {
      if (ALLOWED.has(file)) return []
      const source = readFileSync(join(repoRoot, file), 'utf8')
      return [CLOSING_LIMIT, OPTION_LIMIT, CONFIG_LIMIT].flatMap((pattern) =>
        Array.from(source.matchAll(pattern)).map((match) => `${file}:${source.slice(0, match.index).split('\n').length}`))
    })
    expect(
      offenders,
      'A test with a time limit of its own overrides the one limit in vitest.config.ts, on GitHub too. '
      + 'Remove it; if the test is slow, make it lighter — `npm run test:run` times every test on its own.',
    ).toEqual([])
  })

  test('scheduled functions are waited for by real time, never a count of clock turns', () => {
    const offenders = files.flatMap((file) => {
      const source = readFileSync(join(repoRoot, file), 'utf8')
      return Array.from(source.matchAll(TURN_COUNTED_WAIT)).map((match) => `${file}:${source.slice(0, match.index).split('\n').length}`)
    })
    expect(
      offenders,
      '`finishAllScheduledFunctions` gives up after ten thousand clock turns, which a cold module outlasts under a busy run. '
      + 'Use `await finishScheduled(t)` from `src/test/finishScheduled.ts`.',
    ).toEqual([])
  })

  const offendersOf = (find: (file: string, source: string) => number[]) => files.flatMap((file) => {
    const source = readFileSync(join(repoRoot, file), 'utf8')
    return find(file, source).map((at) => `${file}:${source.slice(0, at).split('\n').length}`)
  })

  test('no test moves the fake clock in a loop, a counted number of times', () => {
    const offenders = offendersOf((_, source) => loopBodies(source).filter((loop) => CLOCK_MOVE.test(loop.body)).map((loop) => loop.at))
    expect(
      offenders,
      'A loop that moves the clock "N times and hopes" runs out before cold code has loaded in a busy run. '
      + 'Wait for the work itself: `whileMovingClock` (src/test/realTime.ts), `finishScheduled` or `finishDueNow` (src/test/finishScheduled.ts).',
    ).toEqual([])
  })

  test('no test moves the clock and hopes the work got there', () => {
    const offenders = offendersOf((_, source) => Array.from(source.matchAll(CLOCK_PUMP)).map((match) => match.index ?? 0))
    expect(
      offenders,
      'Moving the fake clock to its next timer, or running every timer once, finishes nothing that has not yet reached a timer — '
      + 'and under a busy run it has not. `await whileMovingClock(work)` (src/test/realTime.ts) moves it until the work is done.',
    ).toEqual([])
  })

  test('no test reads a deadline from a clock fake timers replace', () => {
    const offenders = offendersOf((_, source) => (/\bvi\.useFakeTimers\s*\(/.test(source)
      ? Array.from(source.matchAll(CLOCK_READ)).map((match) => match.index ?? 0)
      : []))
    expect(
      offenders,
      'Vitest 4\'s fake timers replace `process.hrtime` and `performance.now` too, so time read from them is fake. '
      + 'Use `realDeadline` (src/test/realTime.ts), which keeps a real timer from before the fakes.',
    ).toEqual([])
  })

  test('no test sleeps long enough to be waiting for something', () => {
    const offenders = offendersOf((_, source) => Array.from(source.matchAll(REAL_SLEEP))
      .filter((match) => Number(match[2].replace(/_/g, '')) >= 50)
      .map((match) => match.index ?? 0))
    expect(
      offenders,
      'A sleep is a guess at how long something takes; a busy run outlasts it, and the test then checks nothing or fails. '
      + 'Wait for what it does (`waitFor`, `findBy…`, `whileMovingClock`).',
    ).toEqual([])
  })

  test('a test that works out today keeps away from midnight', () => {
    const offenders = offendersOf((_, source) => (CLOCK_FIXED.test(source)
      ? []
      : Array.from(source.matchAll(TODAY_FROM_CLOCK)).map((match) => match.index ?? 0)))
    expect(
      offenders,
      'A test that works out "today" from the real clock, beside code that works it out again, fails on the run that crosses midnight. '
      + 'Call `useMiddayUtc()` (src/test/realTime.ts) before each test, and `vi.useRealTimers()` after.',
    ).toEqual([])
  })

  test('a test whose rows carry fixed days runs on a fixed day', () => {
    const offenders = offendersOf((_, source) => (DAY_WRITTEN.test(source)
      ? Array.from(source.matchAll(/\bbeforeEach\s*\(/g))
        .filter((match) => CLOCK_ON_TODAY.test(callArguments(source, (match.index ?? 0) + match[0].length - 1)))
        .map((match) => match.index ?? 0)
      : []))
    expect(
      offenders,
      'A plain `vi.useFakeTimers()` starts on the real date: rows written for "2026-09-23", beside code counting from today, '
      + 'pass the week the test is written and fail a fortnight later (2026-10-08). Start it with `useFixedDay()` (src/test/realTime.ts).',
    ).toEqual([])
  })

  test('a screen whose figures end on a written day runs on a fixed day', () => {
    // The screens' calendar periods count from today: Search Console's tests, figures to 26 September, read "Last
    // month" as September in October and as October on 2 November, which none of their figures reach — 23 failed
    // that morning (2026-11-02). A shared fixture's newest day counts as the test's own.
    const fixtures = readdirSync(join(repoRoot, 'src/test'))
      .filter((name) => /\.tsx?$/.test(name) && !/\.test\./.test(name))
      .filter((name) => NEWEST_WRITTEN.test(readFileSync(join(repoRoot, 'src/test', name), 'utf8')))
      .map((name) => name.replace(/\.tsx?$/, ''))
    expect(fixtures.length).toBeGreaterThan(0)
    const offenders = offendersOf((file, source) => {
      if (!file.endsWith('.tsx')) return []
      const dated = NEWEST_WRITTEN.test(source) || fixtures.some((name) => source.includes(`from "@/src/test/${name}"`))
      return dated && !DAY_FIXED.test(source) ? [0] : []
    })
    expect(
      offenders,
      'A screen test whose website\'s figures end on a written day ("newestDay: \\"2026-09-26\\"", here or in a shared fixture) passes '
      + 'the month it is written and fails when the calendar moves past them. Call `useScreenDay("<the day after>")` '
      + '(src/test/realTime.ts) before each test, and `vi.useRealTimers()` after.',
    ).toEqual([])
  })

  test('two collection runs hours apart run at a fixed moment', () => {
    // A week's purchases are keyed by a seven-day period counted from 1 January 1970, a Thursday: a run thirteen hours
    // back on the real clock fell in last week's on a Thursday morning, was bought again, and "Collect now pressed twice
    // in a day buys once" failed until 1pm (2026-11-26). The test's own text up to the run must fix the moment.
    const offenders = offendersOf((_, source) => Array.from(source.matchAll(RUN_BACK_ON_CLOCK))
      .filter((match) => /\bDate\.now\(\)\s*-/.test(callArguments(source, (match.index ?? 0) + match[0].length - 1)))
      .filter((match) => {
        const opened = source.lastIndexOf('test(', match.index)
        return !MOMENT_FIXED.test(source.slice(Math.max(0, opened), match.index))
      })
      .map((match) => match.index ?? 0))
    expect(
      offenders,
      'Two collection runs a few hours apart on the real clock cross a day, a week or 30 days when the run happens near one. '
      + 'Run the test inside `atMidPeriod(…)` (convex/seoCollection.test.ts), or set the pretend clock to a fixed moment.',
    ).toEqual([])
  })

  test('rows saved before the tests are saved on the tests\' fixed day', () => {
    // The test database's clock never moves back once it has saved: rows saved in `beforeAll` on the real date, beside
    // a day fixed only before each test, read "this month" as the real one (Search Console at five times, 2026-11-02).
    const offenders = offendersOf((_, source) => {
      if (!/\bbeforeEach\s*\(/.test(source) || !DAY_FIXED.test(source)) return []
      return Array.from(source.matchAll(/\bbeforeAll\s*\(/g))
        .filter((match) => {
          const body = callArguments(source, (match.index ?? 0) + match[0].length - 1)
          return ROWS_SAVED.test(body) && !DAY_FIXED.test(body)
        })
        .map((match) => match.index ?? 0)
    })
    expect(
      offenders,
      'Rows saved in `beforeAll` before the day is fixed are saved on the real date, and the test database never moves '
      + 'its clock back: fix the day at the start of `beforeAll` too, the same day each test uses.',
    ).toEqual([])
  })

  test('every wait on screen takes the one default', () => {
    const offenders = offendersOf((_, source) => [
      ...Array.from(source.matchAll(SCREEN_WAIT))
        .filter((match) => /\btimeout\s*:/.test(callArguments(source, (match.index ?? 0) + match[0].length - 1)))
        .map((match) => match.index ?? 0),
      ...Array.from(source.matchAll(/\bvi\.waitFor\s*\(/g)).map((match) => match.index ?? 0),
    ])
    expect(
      offenders,
      'A wait on screen with a limit of its own is shorter than the default a busy run needs, and `vi.waitFor` ignores the default. '
      + 'Drop the limit, and use Testing Library\'s `waitFor` or `findBy…`: the one default is in vitest.setup.ts.',
    ).toEqual([])
  })

  test('a sentence in the eye\'s panel is read through findSaid', () => {
    const offenders = offendersOf((_, source) => Array.from(source.matchAll(/await openHakkenSees\(\);\s*(?:\/\/[^\n]*\s*)*(?:expect\(\s*)?(?:await\s+)?screen\.(?:findByText|getByText|queryByText)\(\s*\//g))
      .map((match) => match.index ?? 0))
    expect(
      offenders,
      'The panel\'s words come in one at a time, each in a piece of its own, so `findByText` cannot find a sentence with every word on screen. '
      + 'Use `findSaid` from src/test/openHakkenSees.ts.',
    ).toEqual([])
  })

  // Pages competing for the last 12 months held 24.8 MB alone and read 33.7 MB once in a full run, past its line (20 November
  // 2026): other work alive in the worker counts with the answer. Memory is measured only through `heldBy`, which keeps the
  // least of several measures, and never beside a metered read of the same call.
  test("memory is measured only through heldBy, which keeps the least of several", () => {
    const meter = readFileSync(join(repoRoot, 'src/test/heapMeter.ts'), 'utf8')
    expect(meter).toMatch(/export const HELD_MEASURES = [3-9];/)
    expect(meter).toContain('if (least === null || bytes < least.bytes)')
    // Called, not mocked: a test of a step's own memory figure stands in for the runtime (`convex/utils/stepMemory.test.ts`).
    const measuring = files.filter((file) => /process\.memoryUsage\(\)/.test(readFileSync(join(repoRoot, file), 'utf8')))
    expect(measuring, 'Measure memory with heldBy (src/test/heapMeter.ts).').toEqual([])
    const meteredInside = files.filter((file) => /heldBy\(async \(\) => [^\n]*meter\.db/.test(readFileSync(join(repoRoot, file), 'utf8')))
    expect(meteredInside, 'heldBy asks its function several times: count what it reads in a call of its own.').toEqual([])
  })

  // Written with the folder's real name, `(dashboard)`, it matched nothing: brackets are pattern syntax, so Arcade's tests
  // went on running on every push, and nothing failed to say so (CI #54, 2026-11-04).
  // CI #55, 2026-11-06: 9,080 tests passed and the run failed, as a log was still on its way when a file closed.
  test("a test's logs never go through Vitest's channel, on every project", () => {
    const config = readFileSync(join(repoRoot, 'vitest.config.ts'), 'utf8')
    expect(config).toContain('const LOGS_GO_STRAIGHT = { disableConsoleIntercept: true }')
    const projects = config.match(/\.\.\.STUBS_PUT_BACK,/g)?.length ?? 0
    expect(projects).toBeGreaterThanOrEqual(2)
    expect(config.match(/\.\.\.LOGS_GO_STRAIGHT,/g)?.length ?? 0).toBe(projects)
  })

  // The Sites speed test skips a run measuring coverage, so every project is told whether this one does.
  test('a run measuring coverage is told to every project', () => {
    const config = readFileSync(join(repoRoot, 'vitest.config.ts'), 'utf8')
    expect(config).toContain("const COVERAGE_TOLD = { env: { HAKKEN_MEASURING_COVERAGE: MEASURING_COVERAGE ? '1' : '' } } as const")
    const projects = config.match(/\.\.\.STUBS_PUT_BACK,/g)?.length ?? 0
    expect(config.match(/\.\.\.COVERAGE_TOLD,/g)?.length ?? 0).toBe(projects)
  })

  // 2026-11-07, a coverage run, and 2026-11-17, the first run after Vitest 5.1: with nothing prepared, the eye's first press
  // waited past the twenty seconds and then the minute a wait was given here, and took 74 seconds where it takes one. A run here
  // with nothing prepared is as slow as GitHub's, so the wait and the test's limit are each one value everywhere, never shorter
  // here, and the wait leaves the test a minute to say what it was waiting for.
  test('a wait on real time and a test limit are each one value everywhere, the wait a minute inside the limit', () => {
    const config = readFileSync(join(repoRoot, 'vitest.config.ts'), 'utf8')
    const realTime = readFileSync(join(repoRoot, 'src/test/realTime.ts'), 'utf8')
    const limit = /^const TEST_TIMEOUT_MS = ([\d_]+)$/m.exec(config)?.[1]
    const wait = /^export const REAL_WAIT_LIMIT_MS = ([\d_]+);$/m.exec(realTime)?.[1]
    expect(limit, 'TEST_TIMEOUT_MS is a plain number in vitest.config.ts, the same on every machine').toBeDefined()
    expect(wait, 'REAL_WAIT_LIMIT_MS is a plain number in src/test/realTime.ts, the same on every machine').toBeDefined()
    const ms = (value: string | undefined) => Number((value ?? '').replaceAll('_', ''))
    expect(ms(wait)).toBeGreaterThanOrEqual(120_000)
    expect(ms(limit) - ms(wait)).toBeGreaterThanOrEqual(60_000)
  })

  test("Arcade's tests can be left out, and the check before a push keeps them", () => {
    const config = readFileSync(join(repoRoot, 'vitest.config.ts'), 'utf8')
    const pattern = /const ARCADE_CODE = '([^']+)'/.exec(config)?.[1] ?? ''
    expect(pattern).not.toMatch(/[()]/)
    const anArcadeTest = 'src/app/(dashboard)/app/arcade/ronins-run/engine/Levels.test.ts'
    expect(existsSync(join(repoRoot, anArcadeTest))).toBe(true)
    expect(matchesGlob(anArcadeTest, pattern)).toBe(true)
    expect(matchesGlob('src/app/(dashboard)/app/analytics/googleAnalyticsLook.test.tsx', pattern)).toBe(false)
    // Pushes to dev are checked on this computer since 2026-11-30 (.husky/pre-push), with
    // Arcade's tests in: the flag may be named there in a comment, never set.
    const hook = readFileSync(join(repoRoot, '.husky/pre-push'), 'utf8')
    const setsTheFlag = hook.split('\n')
      .filter((line) => line.includes('HAKKEN_SKIP_ARCADE_TESTS') && !line.trim().startsWith('#'))
    expect(setsTheFlag).toEqual([])
  })

  test('the run is set as measured, and the one default for screens is where it is said to be', () => {
    const config = readFileSync(join(repoRoot, 'vitest.config.ts'), 'utf8')
    expect(config).toMatch(/\.\.\.\(LOCAL_RUN \? \{ maxWorkers: '50%' \} : \{\}\)/)
    // Transformed files kept here only (Vitest 5 keeps them by default, GitHub too); each project its own config.
    expect(config).toMatch(/^    fsModuleCache: LOCAL_RUN,$/m)
    expect(config.match(/^        extends: false,$/gm)).toHaveLength(2)
    expect(config).toMatch(/const STUBS_PUT_BACK = \{ unstubEnvs: true, unstubGlobals: true \} as const/)
    expect(config.match(/\.\.\.STUBS_PUT_BACK/g)).toHaveLength(2)
    const setup = readFileSync(join(repoRoot, 'vitest.setup.ts'), 'utf8')
    expect(setup).toMatch(/configure\(\{ asyncUtilTimeout: SCREEN_WAIT_MS \}\)/)
    // And no timer a screen sets outlives its test (src/test/testTimers.ts; CI #26).
    expect(setup).toMatch(/^clearTimersAfterEachTest\(cleanup\);$/m)
  })

  test('the one limit is where it is said to be', () => {
    const config = readFileSync(join(repoRoot, 'vitest.config.ts'), 'utf8')
    expect(config).toMatch(/^const TEST_TIMEOUT_MS = 180_000$/m)
    expect(config.match(/testTimeout: TEST_TIMEOUT_MS/g)).toHaveLength(2)
  })
})
