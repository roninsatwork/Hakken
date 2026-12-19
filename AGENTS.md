# Hakken Agent Handoff

This is the repo-level handoff for future coding agents. Treat this file as the first local project guide to read after the user's latest instructions.

## Which repository is this?

**This is Hakken. All work happens here.**

Hakken was **cloned** from Sonae on 2026-09-21. This was not a rename — both
repositories exist and both are kept:

| | Local path | GitHub | Status |
|---|---|---|---|
| **Hakken** | `~/Projects/Hakken` | `roninsatwork/Hakken` | **Active. Do all work here.** |
| **Sonae** | `~/Projects/Sonae` | `roninsatwork/Sonae` | Upstream framework. Leave alone. |

Sonae is the reusable framework and continues in its own right, maintained
separately. Hakken is the first product built on top of it. Never edit, commit
to, or push to the Sonae folder or repo unless the user explicitly asks.

**On the git remotes here:** `origin` is `roninsatwork/Hakken` — push product
work there. `upstream` is `roninsatwork/Sonae`, kept only for pulling framework
updates; never push to it. The remotes were swapped on 2026-09-21, because
tools that name a project from `origin` (including the Claude desktop sidebar)
were displaying this repository as "Sonae".

## Product Context — read this before you build anything

**Hakken** (発見, discovery) works out which of a business's digital assets make
money and why the rest don't, fixes the broken stage, and proves the result in
leads and sales. Read [PRODUCT.md](PRODUCT.md) before any product work; the
research behind it is in [docs/product/](docs/product/index.md).

Three things to hold onto:

- **The product is not built.** This repository is the agentic framework it will
  be built on — a clone of the **Sonae** framework taken on 2026-09-21, with
  Sonae itself still live upstream. PRODUCT.md Part
  Two is what the code does today; Part Three §31 is the Hakken product surface,
  all of it unbuilt. Never describe a Part Three item as though it exists.
- **The product is Hakken. Nothing here is called Sonae.** Everything was
  renamed on 2026-09-21 — components, Convex functions and tables, config
  files, webhook headers, Stripe metadata keys, the widget surface,
  deployment names, test fixtures, CSS classes and every user-facing string.
  The only `Sonae` left is the URL of the upstream repository this was cloned
  from, and the prose above explaining that relationship. If you find any
  other `sonae`, it is a miss — rename it.
- **The rename knowingly broke external integrations.** Webhook receivers,
  Stripe metadata on live subscriptions, embedded widget snippets, DNS and
  Cloud Run resources still expect the old names. This was accepted
  deliberately; they are being fixed over time. The cutover checklist —
  what broke, and what to reconfigure — is PRODUCT.md §33. Do not "fix" a
  failure by renaming something back to `sonae`.
- **Everything in `docs/product/` is a dated record.** Do not edit those files
  to match later decisions. Supersede them with a new dated document, or record
  the change in PRODUCT.md's change log.
- **Insights is the service firm, and the app's strongest intelligence and
  strategy** (Anthony, 2026-12-06: "insights is supposed to act like a service
  firm, it replaces them", "this needs to be the strongest area in the app in
  terms of intelligence and strategy"). Read
  `docs/plans/active/insights-vision-2026-12-06.md` before any Insights work.
  - **Advice and strategy lead.** The other sections report; Insights finds
    what they don't show, sets the strategy and takes the client on a journey.
    Every page's eye says what should change, where, and against which
    tracked website, when it's pressed. The page itself shows no advice
    (2026-12-12, below).
  - **Hakken's own data first**: every section's saved figures and Reading
    room. More data, and agents, when the strategy needs them. How it's got
    was settled on 2026-12-07: "if we need more data we strengthen the pillar
    it comes from - as that's the whole point of hakken". The section the
    figure comes from (Search Console, Google Analytics and the rest) keeps it
    or collects it, and Insights reads it from there. Insights never asks
    Google or another source itself.
  - **Insights reads what the sections' own screens read** (Anthony,
    2026-12-15: "insights is supposed to read the current search console
    and google analytic data", then "how can you remember this for other
    agents"). Insights → Pages' events part came out empty for every
    website, while Google Analytics' own page screen showed the same page's
    views and conversions. It read a new list added that day, which no
    website held yet. Before an Insights part reads a figure, open the
    section screen that shows it and read the same saved list through the
    same read. Never add a list that only Insights reads. A new list starts
    empty for every website already connected. If no section keeps a
    figure, strengthen that section first, with a catch-up for websites
    already connected, agreed with Anthony before it's built.
  - **Last year comes from what the sections keep, as monthly totals**
    (Anthony, 2026-12-16: "we ingest data from google analytics and search
    console going back 16 months or 24 months then we ingest new stuff each
    night", "this is for every website", "we dont need to compute anything
    new for the insights pages we should have it in the nightly fetches").
    Every figure an Insights page shows or compares with, a year back
    included, is what a section filled on connecting and keeps each night,
    for every website and every page. Nothing waits on a catch-up started by
    hand, and nothing is kept for tracked pages only. A page a year back is a
    month's total, never its days: November 2026 is set against November
    2025 as two totals, beside the chart, not as a dashed line on a
    day-by-day chart ("we can summarise monthly totals this november vs
    last november just not day by day"). Google Analytics keeps a page's
    months for two years (`HISTORY_REACH_DAYS`). Search Console keeps them
    for 16 months since 16 December 2026 (`searchConsolePageMonths`), asked
    of Google by the nightly build for every website: it had kept a page only
    60 days and 26 weeks from 7 October (`keep-less-history-plan.md`, part 3).
  - **Search Console and Google Analytics keep 90 days day by day**
    (Anthony, 2026-12-16: "lets make this 90 days as a rule please"). Every
    list each section keeps (pages, searches, a search's pages, countries,
    devices) is held a day at a time for at least the last 90 days, for every
    website. Google Analytics keeps 92 (`ANALYTICS_DAYS_KEPT`). Search
    Console's `DAYS_KEPT` was cut from 90 to 60 on 7 October 2026 to store
    less, and went back to 90 on 16 December. Never under it without his word.
    Its screens read from where a website's lines begin (`dayLineOf`), never
    from the constant alone, and its nightly run fetches any shown day inside
    the 90 whose lines are missing (`linesMissingFrom`).
  - **It stays inside Insights.** A click on an Insights page opens an
    Insights page, never another section's page or another website.
  - **Ask Hakken is prominent on every Insights page, with the eye.**
- **The Insights section was taken out on 4 December 2026, to start again**
  (Anthony: "i want to delete the insights section and start again"). Its
  pages, runs, Admin screens and Ask Hakken read are gone; old addresses
  forward to the Dashboard. What it's for stays: join every source so AI finds
  what nobody looked for (`docs/plans/active/insights-removal-2026-12-04.md`).
  The eye on every page stays, and so do its writers (`insightsAsk.ts`,
  `insightsToolAsk.ts`, `insightsTools.ts`, `insightsTeam.ts`), the Insights
  team's agents and every table in `insightsSchema.ts`. The 29 October audit
  and sections-only plan describe the code that went.

## Billing Framework Handoff

Before changing billing, read the [approved billing experience and handoff](docs/plans/active/optional-billing-starter-proposal.md#approved-billing-experience--2026-09-14) and [Stripe operator guide](docs/operator/stripe-billing.md). Company admins use **Billing in the user frontend** (`/app/settings/billing`) and have **zero access to platform Admin**. Super-admin setup and oversight live at `/admin/settings/billing`; Stripe owns hosted payments, invoices and customer financial management. Each clone uses one operator-owned Stripe account. Saved backend settings override the JSON clone defaults; credentials stay in the backend environment. Keep paid-company and covered-user counts distinct from revenue or per-seat billing. The [dated verification record](docs/plans/active/product-building-foundations-plan.md#billing-experience-verification--2026-09-14) separates local implementation from live Stripe acceptance and deployment; never treat one as proof of the other.

## The Local App's Address

**The local app is `http://hakken.localhost:3000`** (Anthony, 2026-10-29).
Never `localhost:3000` and never `127.0.0.1:3000`. Convex's `SITE_URL` on the
dev deployment has been `http://hakken.localhost:3000` since mid-October 2026,
so Google sign-in only comes back to that address; any other hostname lands
you on `/login` again. The separate hostname also keeps Hakken's sign-in
cookies apart from the other Convex Auth apps on this machine, which share
one cookie jar on plain `localhost` whatever the port. Every `.localhost`
name resolves to the machine itself without a hosts-file entry.

Start it with `npm run dev` and `npm run convex:dev` (or `.claude/launch.json`'s
`next-dev`, which opens at that address), and open it in Anthony's Chrome,
which is signed in there.

**Restart both straight after any install that changes `next` or `convex`**
(2026-11-17). A running server keeps the old version in memory while the new
one sits on disk, and every page of the app failed (500) until it was
restarted. Restart first, then run the checks.

## Current Branch Rules

- Daily development happens on `dev`.
- `main` is production. A push to `main` triggers `.github/workflows/deploy.yml`.
- Before editing, run `git branch --show-current`. If it is `main`, switch to `dev` before making changes.
- Do not push after every small task. Batch related fixes, verify them, then push only when the user asks. Every push to `dev` runs the full check on this computer first (`.husky/pre-push`) and waits for it. See **What a push costs** below.
- After merging or pushing to `main`, switch back to `dev` before continuing feature or cleanup work.

## Clean up spare worktrees after a push

After GitHub accepts an update to Hakken's `dev` branch, cleanup runs on this
computer. Leave the pre-push checks in place. Git has no post-push hook, so
`.husky/reference-transaction` checks the new `origin/dev` entry was made by
a push. Husky's standard hooks omit this one. `npm run prepare` installs it
with the same launcher as the pre-push hook.

- Only remove registered checkouts directly under `.claude/worktrees/` whose
  last commit is in the push. Keep every branch. Never force removal.
- Keep open, locked, detached, recently used or unfinished checkouts. Allow
  24 hours after checkout or Git activity. Keep local edits, untracked files
  and ignored files such as `.env.local`. Only known generated files may go.
- Lock a checkout with `git worktree lock <path>` if it must stay between
  sessions. Unlock it when finished. The next eligible push will check again.
- Run `npm run worktrees:preview` from the primary checkout to see what would
  go. If the hook skips a folder, leave it for a later push or review it.
  A cleanup error does not undo the push.

## Git in Codex Desktop

- In Codex Desktop, prefer Apple system Git for network operations: `/usr/bin/git pull`, `/usr/bin/git fetch`, and `/usr/bin/git push`.
- The bundled Codex Git can fail against the HTTPS GitHub remote with `could not read Username for 'https://github.com': Device not configured`, even when the user's normal machine credentials work.
- If a normal `git pull` or `git fetch` fails with that credential error, retry the same operation with `/usr/bin/git` before asking the user to fix GitHub auth.
- The remote is expected to be `https://github.com/roninsatwork/Hakken.git`; do not change its transport without the owner's instruction.

## Mac Studio network safety

On 2026-11-23, the whole Mac Studio lost internet access twice. Reboots restored
it temporarily. Security tests had used a temporary Lima VM the night before;
whether that caused the first outage is unknown. During the second outage, the
Mac routed internet traffic through Ethernet even though Ethernet had only a
self-assigned address and no router. Putting Wi-Fi first and disabling the
broken Ethernet network service restored web access without another reboot.

Anthony has explicitly said never to use a VM on this Mac again. Do not start,
stop, install, or use any local VM for Hakken work. Do not change the Mac's
network settings for a repo check. Use a separate machine or remote isolated
test environment when one is available; otherwise report the check as pending.

## Progress Reporting

- For roadmap, plan, or multi-step product builds, include a percentage-complete estimate in user updates and final summaries.
- Report both the overall roadmap progress and the current slice/phase progress when they differ.
- Update the estimate when scope changes, after meaningful implementation milestones, and before pausing, committing, or handing work back.
- Use plain estimates such as "Overall: 10%. Current slice: 40%." Do not wait for the user to ask for percentages.
- **Give the man-days left beside the percentages, every few steps while building** (Anthony, 17 December 2026: "can i have regular updates with % complete and man days left please"). For example: "Overall: 75%. This plan: 55% built, about 5 man-days left."

## Clear Communication

- Use simple, direct language. If the user says they do not understand, stop and restate the point in plainer words before continuing.
- When asking for approval, say exactly whether the user needs to do anything. Use wording such as "You do not need to record, test, or click anything. I am only asking for approval to proceed."
- When the user asks "what's next", answer with the next concrete action first. Do not lead with internal proof terminology, long roadmap summaries, or multiple abstract options.
- Translate technical terms into product meaning. For example, explain "schema-v3 packet is missing" as "we do not have a current saved recording with the new evidence format."
- Keep progress updates short and practical: what was checked, what was found, what will happen next, and whether the user needs to act.
- Do not hide blockers behind jargon. State the blocker plainly, the evidence for it, and the next useful action.
- **Every question is explicit about what it asks** (Anthony, 2026-12-05: "we need to make a rule to remember you need to be explicit and clear around what you are asking"). He couldn't answer "Add and remove websites, or connect Google?", which spoke of "the Sites list" when a company's websites are listed in every section. Ask it like this:
  - **Use one real example.** Name a company, a website, a page ("say Ronins buys newshop.co.uk"), never a category ("websites") or a code name.
  - **Name where it is as he sees it.** The section and page by the name on the menu, never a route, a table or a part of the app he can't point to.
  - **Say what happens today**, in that example, and who does it: him, the client's admin or Hakken.
  - **Say what changes under each answer**, in the same example, with what it costs or deletes.
  - **End with short reply words** he can send back for each answer.
  - **"I don't understand" is not an answer.** Ask the same question again, in plainer words and with the example, and never choose for him.

## User Alignment And Approval

- Default to questions before action. Keep asking short clarifying questions until the user explicitly says "go", "go for it", "approved", or an equally clear instruction for the specific next action.
- Approval for one action does not approve extra actions. Do not expand a "go" for investigation into repeated runs, saves, browser tests, proof gates, product changes, commits, pushes, or roadmap edits unless those exact actions were named and approved.
- When proposing work, ask one clear question and wait. Phrase it plainly, for example: "Do you want me to run one automated capture/save test now?" or "Do you want me to create the three real recordings now?"
- Before changing product behaviour, user-facing UX, roadmap scope, acceptance criteria, proof contracts, data schemas, capture/scoring semantics, or implementation direction, discuss the intended change with the user first.
- Present the proposed outcome, affected surfaces, important states, risks/tradeoffs, and verification plan, then obtain explicit approval before writing product or contract-changing code.
- This approval rule is not limited to visible UX. Treat movement capture, Replay/Game runtime behaviour, proof gates, saved-recording requirements, scoring correspondence, and roadmap status changes as user-alignment surfaces.
- Feedback, criticism, and brainstorming do not authorize implementation.
- If feedback materially changes an already approved direction, pause and agree the revised direction before continuing implementation.
- Read-only investigation, repo-state checks, local evidence gathering, and non-mutating diagnostics may proceed without waiting, but agents must report what they are checking and ask before acting on any material change discovered.

## Rules Live In The Repo

**Read [docs/developer/working-with-anthony.md](docs/developer/working-with-anthony.md)
before your first piece of work** (Anthony, 17 December 2026). He switches
between Claude profiles and Codex. Until that day many of his rules sat only in
one Claude profile's private memory, so a switch lost them. That file holds
them now: how he asks for work and approves it, how to check it, and his rules
for canvases, screens and words. It also lists the questions still waiting on him.

- **A new rule he gives goes into the repo that day**: into `AGENTS.md`, that
  file, or the guide it belongs to, with the date and his words. Never only
  into a tool's private memory, which no other profile or tool can read.
- **Where a piece of work stands goes in its plan** under `docs/plans/active/`:
  what's built, what's committed and what waits on his go. Git already holds
  the commits.
- A tool's private memory may keep a pointer to the repo file, never the only
  copy of a rule.

## What A Push Costs

**A push to `dev` is checked on this computer, and GitHub runs nothing costly**
(Anthony, 2026-11-30: "we really need to reduce the mins"). The account ran
out of its 3,000 free GitHub minutes on 27 November 2026 and billing started.
Hakken's check used 253 of them that month, about 18 a push, beside Conterra's
2,430 and Sonae's 598. It had reached 90% in July 2026 too, with 221 pushes to
`dev`. Hakken now follows Conterra's set-up (its commit `7b52412b`):

- **Before every push to `dev`, `.husky/pre-push` runs the steps GitHub ran**:
  `verify:env`, `check:guards`, `typecheck`, `lint`, `test:coverage`,
  `coverage:check` and `test:e2e:smoke`. If one fails, the push stops. Husky
  puts the hook in place on `npm install` or `npm ci` (`"prepare": "husky"`).
  A push that changes only `docs/` or `.md` files isn't checked, as GitHub
  skipped the same ones. The hook puts nvm's Node `24.22.1` first, because the
  Mac's own `node` is another version. Once the check passes it marks the
  commit on GitHub as checked on this computer ("mac-checks",
  `scripts/mark-checked-on-mac.mjs`).
- **The push waits for the check, about eight minutes.** The first run on the
  Mac Studio took 7m 44s (2026-11-30): 5m 37s of tests with coverage, 1m 25s
  of lint, 22s of smoke tests and 17s of guards. From a tool with a short
  time limit, run `git push` in the background rather than let it be cut off.
- **Never `git push --no-verify`, and never `HUSKY=0`.** Nothing else checks
  `dev` now.
- **CI (`.github/workflows/ci.yml`) runs only by hand** (Actions, then CI, then
  Run workflow) **and on a pull request into `main`.** A pass started by hand
  lets the deploy skip its own checks for that code.
- **The deploy to `main` trusts that mark and does not run the checks again**
  (`deploy.yml`), as Conterra's has since 1 December; Hakken and Sonae added it
  on 14 December so all three work alike. That day a Sonae release spent 18½
  minutes on GitHub repeating tests its Mac had passed in two. The mark is left
  only when the folder tested was the commit pushed, documents aside, and only
  by the GitHub command line tool (`gh`), which must be signed in on this
  computer. With no mark and no passing CI run the deploy runs every check
  itself.
- **Two small jobs still run on GitHub.** The Socket dependency scan runs on
  each push to `dev` that changes code (`socket-security.yml`, about a minute,
  because its key is kept on GitHub). The security audit runs each Monday. The
  real-auth smoke is its own workflow, by hand only (`real-auth-smoke.yml`), so
  a passing CI run always means the checks passed.
- **A fault that shows only on a slow machine now shows at release.** GitHub's
  runner is 10 to 12 times slower and has caught faults the Mac passed (CI #26,
  CI #55). The hook's coverage run is slower than a plain one, and the speed
  check in `npm run check` fails a test still over five seconds alone, which
  catches most of them. Keep every test well under that line.

What GitHub's check costs when it does run, by hand or in a deploy:

- **A check takes about 20 minutes, not the five or six it once did** (measured
  2026-11-04). CI #53 took 26m 33s: 18m 46s of tests with coverage, 3m 49s of
  types and 2m 9s of lint. It was 10 minutes on 2026-09-21, with half the test
  files. The same code can take 1.6 times as long on one of GitHub's machines as
  another, so one run proves little: compare steps, not totals. The billed time is
  the job's on the run's Usage tab; the list can show more.
- **What made it faster on 2026-11-04.** The test database goes straight to a
  value's records (below), which took a fifth off the backend's time. The type
  check runs on TypeScript 7 (`typescript-7` in `package.json`): 26 seconds here
  against two and a half minutes. Lint and the scripts stay on TypeScript 6 until
  `typescript-eslint` takes 7, so don't remove either. A push to `dev` left out
  the Arcade game's tests on GitHub from then until 2026-11-30
  (`HAKKEN_SKIP_ARCADE_TESTS`, `vitest.config.ts`). Every check runs them now,
  the hook included.
- **Tried on 2026-11-04 and left out, so don't try them again without something
  new.** Measured with two workers and coverage, as on GitHub:
  - A fake browser per worker (`pool: 'vmThreads'` or `'vmForks'`, as Vitest's own
    hint suggests): 61 seconds became 18 with no coverage, but with coverage it
    saved 9%, and memory reached 10 to 11GB against 4.5GB, on a machine of about 8GB.
  - Keeping prepared code between GitHub's runs (`fsModuleCache`): 684 seconds
    became 673, which restoring a 199MB cache would use up. It saves 45% with no
    coverage, so it stays on here.
  - Bigger machines: only on GitHub's paid organisation plans, and this is a
    personal account.
- A newer CI run on the same branch cancels an older one. `main` is exempt:
  those gate a deploy and each must stand on its own.
- The four-spec browser smoke subset runs in the hook and in every CI run. The
  full browser suite runs only on pull requests into `main`. Leave that split
  alone.

**The failure mode to know about.** The cached dependency tree is keyed on the
lockfile, and this project carries a workaround for an npm bug that installs
the wrong rollup binary on Linux. If a check ever fails on something unrelated
to the change, suspect a stale cache first: bump the suffix in the cache key in
`.github/workflows/ci.yml`.

## Verification Gates

Use Node `24.22.1` (`.nvmrc` / `.node-version`) and run `npm ci` before trusting local verification. The local gate starts with `npm run verify:env`, which checks Node and installed direct dependency versions against `package-lock.json` so stale `node_modules` cannot produce misleading green tests.

Run these before asking the user to merge or push:

```bash
npm run verify:env
npm run lint:all
npm run check
npm run test:coverage
npm run coverage:check
npm run test:e2e:smoke
npm run build
git diff --check
```

**Run GitHub's own steps too, not only `npm run check`** (Anthony,
2026-10-05: "it's obvious GitHub runs slower, you knew that"). GitHub measures
coverage and runs ten times slower, so a fault that needs a slow machine shows
only there: a screen's timer outliving its test passed three full local checks
and failed CI #26. `test:coverage`, `coverage:check` and `test:e2e:smoke` are
what `.github/workflows/ci.yml` runs. Since 2026-11-30 the hook runs them
before every push to `dev`, and a push is ready when they pass here as well.
The smoke tests start their own server on port 3100 in its own build folder
(`.next-e2e`, since 2026-10-29), so the app on port 3000 stays up.

**Two tests run only here, never on GitHub** (Anthony, 2026-09-25): the Sites
speed test (`convex/sitesLoad.test.ts`) and the whole-company planning test in
`convex/seoCollection.test.ts`. Both failed pushes on timing alone — GitHub's
runner is small, busy and slowed by coverage — so they skip when
`GITHUB_ACTIONS` is set. The Sites speed test also skips any run measuring
coverage (`npm run test:coverage`, `npm run gate`), which slows the code it
times past its own limit. The local `npm run check` above is therefore the only
place they run: never push without it. Every other test still runs on GitHub.

**Test time limits** (Anthony, 2026-09-28, after every CI run that failed in
its tests since 2026-09-21 — runs 6, 7, 14, 15 and 18 — failed on a clock, not
a result):

- **One time limit, set in `vitest.config.ts` and nowhere else**: three
  minutes, here and on GitHub, where it only catches a test that hangs. It was
  ninety seconds here until 2026-11-17: a run here with nothing prepared, the
  first after a package changes, is as slow as GitHub's (thirty tests failed at
  random on one, 2026-11-04).
  Never give a test or a hook its own limit (`}, 15_000);`, `{ timeout }`):
  it overrides the config on GitHub too. `src/test-time-limits-drift.test.ts`
  fails one.
- **Speed is judged here, not on GitHub.** GitHub's runner is small and shared,
  measures coverage and starts every file at once: it runs this suite 10 to 12
  times slower than a laptop, and in any full run most of a slow time is
  waiting to load the app's code (a 57ms test measured 6.4s). So
  `npm run test:run` — inside `npm run check` — times every test, times again
  on its own any test over five seconds, and fails if it is still over
  (`scripts/check-test-speed.mjs`). Make a slow test lighter. The list of
  tests slow on purpose in that script may shrink, never grow. Keep a test
  well under five seconds: one near the line passes or fails with the
  machine's load.

**Tests that never flake** (Anthony, 2026-10-05: "i don't want timeouts and
flakes ever again … add whatever rules you need for other agents"). A test
that fails in a full run and passes alone is a fault in the test. Every one
found in September and October 2026 was one of the shapes below; each now has
one way to do it, and `src/test-time-limits-drift.test.ts` fails the others.

- **Wait for the work, never for a count or a guess.** In a full run the first
  call into app code really loads it — seconds, on a busy machine — so "move
  the clock two thousand times", "move it once", or "sleep half a second" all
  run out before the work has started. With fake timers, use the helpers:
  `await whileMovingClock(work)` (`src/test/realTime.ts`; `"next"` to stop at
  each timer), `await finishScheduled(t)` for scheduled functions, and
  `await finishDueNow(t)` for a chain due now but not the work set for later
  (`src/test/finishScheduled.ts`). All three are bounded by real time and fail
  a genuine hang in their own words. Never write a loop that moves the clock,
  never `vi.runAllTimersAsync()` / `vi.advanceTimersToNextTimer…()` and hope,
  never a `setTimeout` sleep of 50ms or more to wait for something.
- **That real time is one limit, `REAL_WAIT_LIMIT_MS`: two minutes, here and
  on GitHub** (2026-11-17). The first full run after a package changes has no
  transformed files kept (`node_modules/.vitest-cache`), and every worker
  waits on one queue for the app's code. On the run after Vitest 5.0 → 5.1, the
  eye's first press in `convex/seesAsk.test.ts` took 74 seconds, where it takes
  under one prepared; the twenty seconds this was here, and the minute a
  coverage run got (2026-11-07), each failed such a run and passed the next.
  Never make it shorter here than on GitHub, and never pass a helper a shorter
  wait of its own. To time a cold run, clear `node_modules/.vitest-cache` and
  run `npm run check`.
- **A time limit in app code counts only the slow call it guards**
  (2026-11-11). The wiki's page chooser gives the model five seconds, and its
  clock started before the index and search reads. A run measuring coverage
  spent those seconds loading that code cold, so the model was never asked
  and a test of its pick failed (`convex/wikiActions.ts`). Start a limit's
  clock at the outside call it is for, a model or a fetch, and count only that
  call's time: a test whose mock answers at once then never reaches it,
  however slow the machine. A test with a one-millisecond limit holds the
  wiki's (`convex/wikiActions.test.ts`). The minutes-long step budgets
  (`STEP_BUDGET_MS` and the like) are meant to cover a whole step, reads
  included, and are long enough that no test reaches them.
- **Fake timers fake every clock.** Since Vitest 4 a plain `vi.useFakeTimers()`
  replaces `Date`, `performance.now` and `process.hrtime` too (and `Temporal` from
  Vitest 5, checked 2026-10-22), so a deadline
  read from any of them is fake time. Use `realDeadline()`; to time a test,
  keep `performance.now` before the fakes go in.
- **One wait on screen.** `findBy…` and `waitFor` take the default set once in
  `vitest.setup.ts` (ten seconds here, a minute on GitHub) — it lasts only as
  long as it must. Never give one a `{ timeout }` of its own; never use
  `vi.waitFor`, which the default does not reach.
- **A sentence in the eye's panel is read with `findSaid`** (2026-11-04,
  `src/test/openHakkenSees.ts`). The panel's words come in one at a time, each
  in a piece of its own, so `findByText` can't find a sentence with every word
  on screen: fifteen look tests failed that way when the words began to come in
  like a teleprompter. `src/test-time-limits-drift.test.ts` fails the old way
  right after `openHakkenSees`.
- **Keep days away from midnight.** A test that works out "today" or
  "yesterday" from the clock calls `useMiddayUtc()` before each test and
  `vi.useRealTimers()` after, or fixes the date with `vi.setSystemTime`.
- **A test whose rows carry fixed days runs on a fixed day.** A plain
  `vi.useFakeTimers()` starts on the real date, so rows written for
  "2026-09-23" beside code counting from today ("the last fortnight") passed
  the week they were written and failed a fortnight later (2026-10-08). Such
  a test starts its clock with `useFixedDay()` (`src/test/realTime.ts`; 1
  October 2026 unless given a day) before each test. To find tests that will
  age, run the suite once with `vi.setSystemTime` a year ahead in a setup
  file: that is how ten were found in six files. Ignore failures from
  module-level `Date.now()` or real elapsed time, which only that check
  breaks.
- **Two collection runs hours apart run at a fixed moment** (2026-11-26). A
  week's purchases (Web mentions, Google profiles) and 30 days' are keyed by a
  period counted from 1 January 1970, a Thursday. "Collect now pressed twice
  in a day buys once" opened its first run thirteen hours back on the real
  clock, which on a Thursday morning was last week's period, so it was bought
  again and the test failed until 1pm. Such a test runs inside
  `atMidPeriod(…)` (`convex/seoCollection.test.ts`), and
  `src/test-time-limits-drift.test.ts` fails an `openCycle(…, Date.now() - …)`
  without a fixed moment.
- **A screen whose figures end on a written day runs on a fixed day too**
  (2026-11-02). Search Console's screen tests held figures to 26 September
  and fixed no day: in October "Last month" was September, and on 2 November
  it was October, which none of their figures reach, so 23 tests failed at
  once. A screen test whose website's `newestDay` is written down, in the
  test or in a shared fixture under `src/test/`, calls
  `useScreenDay("<the day after>")` before each test and `vi.useRealTimers()`
  after. Rows saved in `beforeAll` are saved on that same day: fix it at the
  start of `beforeAll` as well, because the test database's clock never moves
  back once it has saved. `src/test-time-limits-drift.test.ts` fails both.
- **A Convex function's clock is pinned** (2026-10-22, `convex-test` 0.0.63 on). Each
  query and mutation sees the clock as it started, never behind the last change saved, as
  Convex does — so with the clock frozen, each saved change moves the next function's clock
  a millisecond on. Assert a time a function saved, or a delay it booked, with
  `aboutMs(…)` (`src/test/realTime.ts`), never `NOW` exactly; move the clock a second, not
  a millisecond, past a limit a test crosses; and set a test's day before it saves anything,
  as its clock never moves back once it has. Fourteen tests broke on the upgrade by one of
  those three.
- **No timer outlives its test.** A screen's timer left running — a "Saved"
  note cleared two seconds later — fired after its test's window was gone on
  GitHub's slower runner and failed a run whose every test had passed (CI #26).
  `vitest.setup.ts` clears every timer a test started once its screens are
  unmounted (`src/test/testTimers.ts`); leave it on, and never count on a timer
  from one test firing in the next.
- **A test's logs go straight to the terminal** (2026-11-06, CI #55: 9,080 tests
  passed and the run failed). Work a test leaves running, such as a scheduled
  function, can log after its file's last test. That message was still in Vitest's
  channel when the file closed on GitHub's busy runner, and Vitest fails the run for
  it: "Closing rpc while onUserConsoleLog was pending". `disableConsoleIntercept` in
  `vitest.config.ts` keeps logs out of that channel, on every project, so it can't
  happen in any file. `src/test-time-limits-drift.test.ts` holds it. Leave it on.
- **Stubs go back by themselves.** The config undoes every `vi.stubEnv` and
  `vi.stubGlobal` after each test (`unstubEnvs`, `unstubGlobals`); stub what a
  test needs in that test or its `beforeEach`, never rely on one carrying over.
- **The run is set as measured; leave it.** Here, `vitest.config.ts` runs half
  the machine's cores and keeps transformed files between runs
  (`fsModuleCache`): the longest wait in a full run fell from 22 seconds to
  under 6. GitHub's runs are untouched.
- **A slow test is made lighter, never excused.** Time it with a real clock,
  find which step costs, and cut what its assertions do not read — the test
  database checks every stored row on each lookup, so rows nobody asserts on
  are the usual cost. A function's answer is copied out of the test database
  whole, so a `t.run` returns only what is asserted: a 45,000-row list
  returned to have its length checked took 1.6 seconds to copy and a quarter
  of a second to read (`convex/googleAnalyticsLoad.test.ts`, 2026-11-02).
- **The test database reads a table's own rows** (2026-10-15), and since
  2026-11-04 goes straight to the records with a field's value, kept in buckets
  as they're saved: a collection spent a third of its time scanning before.
  `convex/testDatabaseShortcuts.test.ts` holds it to what reading the whole table
  finds, however records were added, changed or removed. `convex-test`
  went through every row of every table on each lookup; the backend project
  loads it through Vite with a change that keeps each table's ids
  (`src/test/convexTestTables.ts`, wired in `vitest.config.ts`), which took
  the slowest collection tests from nine seconds to five. A `convex-test`
  upgrade that moves the code it changes fails every backend test at once,
  naming the place: update the change to the new code, never remove it to make
  the run pass. An upgrade can also slow the backend tests without failing
  any: time the slowest files against the old version at the same load before
  trusting it. `convex-test` 0.0.64 ran them a quarter slower, looking for a
  commit time inside every plain value; the same file now skips that look for
  words and numbers and works an index read's range out once a read
  (2026-10-22), with the same answers. Since 2026-11-02 it also answers a
  field equal to a word or a number by comparing the two as they are, reads a
  table's records without checking each id's table again, and passes over a
  kind a value plainly is not, rather than making an error for it:
  Google Analytics' collection tests ran in half the time.
  `convex/testDatabaseShortcuts.test.ts` holds each shortcut to Convex's
  own answers.
- **A drift test never reads what a test run writes.** The repo scan
  (`walkRepoFiles`, `src/test/driftUtils.ts`) skips `coverage/`,
  `test-results/` and `playwright-report/`: a drift test reading coverage's
  half-written `coverage/.tmp` files failed a coverage run on timing alone
  (2026-10-07). A new tool that writes into the tree joins that list in the
  same change; `src/test/driftUtils.test.ts` holds it.
- **Never assert "the last row" of a list ordered by a time a row is stamped
  with** (2026-10-30). A chat refusal is stamped a millisecond ahead
  (`createdAt: now + 1`) and `messages.by_thread` reads by `createdAt`, so a
  line sent in that same millisecond sorts before it: `convex/chat.test.ts`
  failed two full runs in three on it. Assert the row is there, and count
  what must not be, instead of `.at(-1)`.
- **Memory is measured only through `heldBy`** (2026-11-20, `src/test/heapMeter.ts`). Other work alive in the same
  worker counts with the answer: Pages competing for the last 12 months held 24.8 MB alone and read 33.7 MB once in a
  full run, past its 33.5 MB line. `heldBy` measures three times and keeps the least, so its function may only read; a
  test that also counts what it reads (`metered`) counts it in a call of its own. `src/test-time-limits-drift.test.ts`
  fails any other way of measuring.
- **When one still fails in a full run and passes alone**: find its shape, fix
  every test with that shape through the helpers, extend the guard so it
  cannot be written again, and add the rule here — in the same piece of work.
  Never re-run and move on; never fix only the test that happened to fail.

Two different checks guard the code, and it matters which one you are about to
trigger.

**Before every push to `dev`, on this computer** (`.husky/pre-push`, after
`npm run verify:env`), and **on GitHub only when started by hand or on a pull
request into `main`** (`.github/workflows/ci.yml`):

```bash
npm run check:guards
npm run lint
npm run typecheck
npm run test:coverage
npm run coverage:check
npm run test:e2e:smoke
```

It does not build the app and it does not audit dependencies, so a change that
type-checks and passes its tests can still fail on the way to production.

A pull request **into `main`** additionally runs the full browser suite
(`npm run test:e2e`) plus coverage in a second job, the full gate.

**Only on a push to `main`** (`.github/workflows/deploy.yml`), before deploying:

```bash
npm audit --omit=dev --audit-level=high
npm run check:guards      # skipped when a passing CI run or the
npm run lint              # Mac's "mac-checks" mark already covers
npm run typecheck         # this exact code (documents may differ)
npm run test:coverage
npm run coverage:check
npx convex deploy
```

There is no `npm run build` in the deploy any more — deliberate, not an
omission. The Docker image builds the app itself in its builder stage, so a
separate build produced output nothing read; `deploy.yml` explains it inline.

`--omit=dev` is deliberate: only runtime dependencies block a release. The dev
toolchain has carried transitive advisories it couldn't patch, which
`.github/workflows/security-audit.yml` reports weekly without blocking. On
2026-11-17 the full `npm audit` found none, after a `readdir-glob` →
`minimatch` override in `package.json` (Excel export's zip library).

If the local frontend is running on port 3000, stop it before `npm run build`, then restart both services afterwards and open `http://hakken.localhost:3000`:

```bash
npm run dev
npm run convex:dev
```


## Building Or Changing A Page

**Work through [docs/developer/page-checklist.md](docs/developer/page-checklist.md)
for every page you build or change, and have a fresh agent audit the page
against it before Anthony sees it** (Anthony, 2026-12-15: "how do we make
sure future agents stay on track with page requests like this"). Insights →
Pages → one page reached him "riddled with bugs and inconsistencies": 4
clicks from Google beside 0 visits, because Search Console holds fewer days
than Google Analytics. A fresh audit found seven faults, each one an item on
the checklist. In short:

- **Every choice the page offers, on real data in his Chrome**: every period,
  every Compare with choice, each source switched off, loading and a failed
  read. Figures side by side cover the same days and country.
- **Every figure matches the section screen that shows it**, for the same page
  and dates, read through the same saved list.
- **Every link opens its detail inside the section**, and the eye is wired in
  the same piece of work, with one real press on his yes.
- **A helper that didn't build the page audits it** with the checklist and the
  page, never your conclusions, as the fresh reader does for words. Fix what
  it finds before handing back.

**To test what's already built, use [docs/developer/data-audit/README.md](docs/developer/data-audit/README.md)**
(Anthony, 2026-12-16: "an audit and test document that we can reference and
reuse anytime we want a full test or a test of a section or page"). It checks
every figure, chart, drop-down, table and link on real data: worked out right
from what Hakken saved, and matching the source's own report. A sheet per
section lists every screen and part by id (`SC4.2`): Insights, Visibility,
Keyword research, Generative Search, Search Console, Google Analytics and
Clarity. A test asks no source for anything, spends nothing without his yes
and fixes nothing: it writes a dated results file. A page you build or change
has its sheet rows updated in the same piece of work.

## What Hakken Sees On A Screen

**Read [docs/developer/what-hakken-sees-guide.md](docs/developer/what-hakken-sees-guide.md)
before giving any screen's eye a bubble written by the Insights team**
(Anthony, 2026-10-30: "we need to document the lengths that we are going to,
to get this right when we come to build this across every screen"). It holds
the eight rounds the Conversions bubble went through and the rules each left:
the agent reads the screen's own saved data, every number keyed and checked,
no checklist of findings, nothing the screen doesn't speak about.

**The eye is the app's USP: it is never weak, empty or broken on any page,
for any dates** (Anthony, 2026-11-03, after Visits found two things on Last 3
months and failed to load on 6 and 12: "we have a date selection picker FFS …
please add this to your tests and your rules … this is the USP for the app so
it cannot be weak or poor"). A page's eye is done only when all of these hold:

- **Its own findings, ranked, for whatever dates are chosen.** Rules pick the
  biggest things on the page (the headline change, the biggest mover, the
  biggest gap); a bar only keeps out what is too small to trust, never a
  "quiet" period. `convex/utils/sees/pageOwnFindings.ts`.
- **Tested on every period the date menu offers**, this week to the last 12
  months, on More Handles' saved figures (`src/test/fixtures/`,
  `convex/utils/sees/pageFindingsPeriods.test.ts`): each finds the page's
  headline and at least four things. Read a fixture with `readFixture`
  (`src/test/readFixture.ts`), never import it as JSON: 1.3MB imported took the
  type check past its 4GB.
- **Every read the page makes loads on every period**, checked against the dev
  deployment with `npx convex run … --identity` before handing back. A year of
  a long list read whole runs a query out of its 64MB: read such a list a part
  at a time with only the figures needed (`eachSlotRow`).
- **One real press read**, its words and its run log (`seesAnswers` →
  `agentRunSteps`), with the cost said first. A press that was thrown away, or
  a piece that guesses, is fixed in the shared checker (`seesFrom`,
  `judgeLeftOff`), never page by page.

## Words On Screens And Boards

**Read [docs/developer/writing-guide.md](docs/developer/writing-guide.md)
before writing any word Anthony or a client reads** (Anthony, 2026-11-18,
after asking for the same style yet again: "why do I have to ask every day",
then "how do we stop that for other agents"). That's screens, drawings,
canvas notes, emails, Ask Hakken's replies and your replies to him. The
standard is the screens redone with him, and the guide lists them.

- **The checks refuse what a machine can catch.** `npm run check:words`,
  inside `check:guards`, fails a client line in `messages/en.json` with a
  month left unnamed ("the month before"), a colon or a dash joining two
  ideas, or Hakken talking about itself. `npm run check:drawing` holds every
  board to the same rules, plus a sentence said twice on one board and a
  "Compare with" menu that isn't a period. Run it on the canvas's
  `canvas.json` too: it checks the notes.
- **The frozen list may shrink, never grow.** Lines already at fault the day
  it came in are in `scripts/word-style-allowlist.json`. Adding an entry is
  not the fix.
- **Read every string yourself before handing anything back, whoever drew
  it.** A helper's "the check passes" is not that read. The checks can't tell
  whether a line sounds like a person talking.
- **A fresh reader reads every new line before Anthony does. This is a
  required step.** Before a board or a screen's new words reach him, start a
  helper agent that didn't write them. It reads every line against the
  redone screens and signs them off (`node scripts/words-read.mjs`). Fix
  what it finds. If you keep a faulted line, tell Anthony which and why.
  This came in on 2026-11-21. In about ten sessions from 17 November he
  had asked "have you forgotten the language style and reading age", and
  the Features canvas still said "Has what's ticked here, unless you switch
  it off there."
- **The tool asks first** (`.claude/settings.json`, `scripts/words-hook.mjs`).
  The first time a session writes a board, a `canvas.json` or
  `messages/en.json`, the write stops once with the checklist and real
  redone lines. Put each new line beside the redone line it copies, then
  write again. After that each write is checked as it goes in. A canvas
  publish waits for `check:drawing` and a fresh read, and a turn that
  changed screen lines can't end without one. A wireframe skips the fresh
  read (Anthony, 2026-12-07: "Skip for wireframes"): a board marked
  `<!-- wireframe -->`, and a `canvas.json` whose boards are all
  wireframes. The board drawn in full afterwards is read as before. Don't
  work around it. Codex
  sessions don't run these hooks, so run `words-read.mjs` by hand there.
- **Every line must be true, and a copied line is no proof** (Anthony,
  2026-12-04: "question everything", after a canvas copied Fan-out queries'
  "The Google searches AI assistants ran…" from the app. The searches come
  from every assistant; only the rank is Google. The line had stood since
  24 November.) Before a line about what a page shows, where its figures
  come from or what a control does goes on a board or a screen, read the
  code behind it: the page and the query it reads. Check each claim: which
  source, which assistant or search engine, which period, what a count
  counts. A drawn change not yet built must match what the code it would
  reuse really does, or say that part is new. The fresh reader now reads a
  copied sentence of five words or more too, marked as copied, and checks
  it against the code (`scripts/words-read.mjs`). A wrong line found in
  today's app is told to Anthony, never copied on.
- **No em dashes, and no comma before the "and" that ends a list**
  (Anthony, 2026-11-21: "i hate emdashes and oxford commas"). `check:words`
  and `check:drawing` refuse both, and a word the redone screens never use,
  such as "showings".

## Drawing And Building Screens

**Read [docs/developer/drawing-guide.md](docs/developer/drawing-guide.md)
before drawing or building any screen** (Anthony, 2026-10-04, after drawings
drifted from the app: "We cannot go through this with every agent").

- **Drawings use made-up figures. Real data only when he asks for it** (Anthony,
  19 December 2026: "please tell me your not using real data for a wireframe",
  then "if i want realy data i would ask fo rit"). This covers every drawing of a
  screen: a wireframe, a small change to a built page, one chart drawn three ways,
  a canvas in full. Read nothing from dev for it (`npx convex run`, `npx convex
  data`, a copied fixture), and start no helper to gather figures. Agreeing the
  parts is not asking for real data: his own words must ask. Make up figures that
  show the idea, and say on the canvas note that they're made up. Today's
  page as the first board is still copied from his Chrome, as it's a picture of
  what's there already (the agent's reading, not his words). Building and testing a page still use real data, as below. That day an
  agent read 22 answers from dev to draw a shaded band on a chart, and he waited.
  **The tool refuses it** ("Build the block", the same day; `.claude/settings.json`,
  `scripts/real-data-hook.mjs`). Once he asks for a drawing, or an agent writes a
  board, a read of dev is refused in Claude Code. It opens when his own message
  asks for real data, and closes at his next drawing. It lifts when he says to
  build, or when the agent edits the app's code. Don't work around it. Codex
  doesn't run hooks, so there the written rule is all there is.
- **A new screen starts as a wireframe** (Anthony, 2026-12-07, after the SEO
  Report canvas waited on real figures and a long word read: "i want to
  create a wireframe first going forward to other screens, agree the scope
  and then bring in the data we need and fidelity"). Draw the parts in order
  (figure boxes, charts, steps, a table) with headings and stand-in figures,
  mark each board `<!-- wireframe -->`, and agree the scope on it. It's
  still drawn from the kit's components, with new ones where the screen
  needs them, and follows every standard here ("it still needs to follow
  standards"): only its figures are stand-ins. Once he agrees the parts,
  draw in full, which takes the mark off. The figures stay made up until
  he asks for real ones (19 December, above). The point is
  speed ("wireframes only if its faster"): when drawing in full is quicker,
  as for a small change to a screen already drawn, draw it in full, with
  made-up figures.

- **The new look is Way 4, and its parts change in place** (Anthony, 17 December
  2026: "im loving way 4", then "anywhere they are used they are updated
  immediately"). Read [docs/design-system/README.md](docs/design-system/README.md)
  before building or restyling a screen: square corners, thin lines (`border-line`,
  `border-line-faint`, `border-line-control`) instead of filled boxes, labels in
  small capitals, numbers in JetBrains Mono. A new look reaches every page by
  changing the shared part, never by a copy for one page. Client pages wear it now;
  admin pages keep their own boxes and corners until each is redone.
  `docs/design-system/which-version-where.md` records each part.
- **A change he asks for in one place goes everywhere at once** (Anthony,
  17 December 2026: "i ask for things and they are not rolled out everywhere
  only in one place", then "we need consistency which is the whole point of the
  design system"). A mark on one board, a part or a page is the standard for
  every board on the canvas and for the shared part in the app, in the same
  piece of work. Write it into the part's page under `docs/design-system/`,
  put it in the canvas's one redraw tool so every board takes it, and change
  the app's shared part. Never fix only the board he commented on. Before
  handing back, look at every board and name any that still lack it.
- **Every board but today's copy is drawn in the design system** (Anthony,
  17 December 2026, of the Seven tables made lean canvas: "you have not used
  the design system", then "we went through an entire design system ... only
  for you to ignore it"). Its lean and row boards were copies of today's pages
  with columns cut, so they kept today's old layout: no numbered `SectionBar`,
  a filled figure box, a Download CSV row over the table, words in JetBrains
  Mono. Before any board, read `docs/design-system/README.md`, `never.md` and
  each part's README. Only the first board, today's page, is a copy. Every
  other board takes Way 4's layout from the parts, and is checked against
  `never.md` by eye before he sees it. `check:drawing` and the fresh reader
  don't check the design system, so their pass proves nothing here.
- **The look has one record: `hakken.theme.json`**, copied from Admin →
  System Settings → Global Aesthetics by `npm run theme:pull`. Never take a
  colour or font from a drawing, an old canvas, a memory or the code's
  fallbacks. `npm run check` fails while the saved look and the record differ.
- **Draw only from the drawing kit** (`npm run drawing-kit`;
  `docs/design/drawing-kit/README.md`): the app's own stylesheet, and parts
  rendered from the real components. Never copy another canvas's styles.
- **Run `npm run check:drawing -- <board>` on every board before
  publishing** a canvas, and fix what it names.
- **Tables fit the page**: no minimum width, no sideways scrolling.
- **Tables are lean, and more detail is a click through** (Anthony, 2026-11-17:
  "we need to make a table rule, no cluttered tables ever, and if we need more
  detail make a click through"; then, of the lean Keywords board, "thats better,
  how we make this a rule so all tables we draw are like this"). Every table we
  draw or build looks like that board,
  `docs/plans/assets/search-console-keywords-lean-table/TableLean.dc.html`:
  - **The name and at most five more columns.** A tick box that draws a row on
    the chart doesn't count. Anything more about a row goes on the row's own
    screen, which the row opens.
  - **One line a row** ("its the two lines thats not good", "remove the %").
    Nothing stacked in a cell: a move gets its own Up or down column and shows
    the move alone, with no percent under it.
  - **Headings use the industry's own terms** (Anthony, 2026-12-15: "i fail to
    understand how we can take a industry recognised term and make it
    unrecognisable"). Impressions, never Shown. A table's heading says IMPS, with
    the whole word on hover (Anthony, 2026-12-17: "smaller gaps amd called
    impressions IMPS"), drawn with the kit's `ImpsHeading`. A figure box, a chart,
    a hover and a download still say Impressions. There is no letter limit: the
    ten letters once written here came from "impressions is to long a heading",
    said of the Keywords board alone ("that was one table - that's not a global
    rule"). A heading never wraps.
  - **Never a long heading** (Anthony, 17 December 2026, of "Estimated visits a
    month" over a keyword's table of websites: "this is far too big a heading, we
    need a rule to never have headings this long - it's destroying the table and
    I can't see the website names"). A heading is the industry's short name
    (Traffic, Volume, KD, IMPS), with the whole name on hover. He set no number:
    the longest heading on the Seven tables made lean canvas's other boards is
    14 letters ("Top of the map", "Profile check" 13), so draw none longer.
  - **The name never squeezed or wrapped.** It keeps at least 160 pixels
    (`min-w-[160px]` beside its `CUT_COLUMN` share, as All pages) and is cut to
    one line with "…", whole on hover (RecordLinkCell's `cut`).
  - **Look at it in a narrower window**, about 1,330 wide, as well as at 3,200.
  - **"Keep today's screen" never keeps a wide table** (Anthony, 2026-11-23,
    on the Usage redo: "there should be no wide tables at all - we keep it
    clear and simple and move to a detail page", then "you need to remember
    this table rule"). When he keeps a built screen, its layout, boxes, filters
    and words stay, but its table still goes lean on the board and in the
    build. Every column that comes off moves to the row's own page, which the
    row opens, and that page is drawn too. Being on the frozen list is never a
    reason to keep a table wide.
  - **No table scrolls sideways at 1,330, Content gap's included** (Anthony,
    17 December 2026, of the Seven tables made lean canvas: "build lean tables
    and this is our standard going forward";
    https://claude.ai/artifact/QbLJkeXj36q6vNhJmYHWpu). Each of its seven
    tables is drawn three times: today, lean, and the page a row opens. Copy
    them. What comes off a table goes to the row's own page. A table whose
    rows open nothing gets a page for its row (Visits' groups). A page's
    screen keeps its four boxes ("we should only have 4 max", 3 November), so
    a moved figure with no box joins its chart's Show menu (All pages' Time on
    page). Content gap's sideways scroll, approved on 30 September, ended
    here, and `check:drawing` lets a wide table through only on a copy of
    today's page.
  Keywords had nine columns, and in a narrower window its keyword got 68
  pixels, a word to a line. `npm run check:drawing` fails a board's table on
  too many columns, a cell of two lines and a name that wraps. A built table's column count is enforced too:
  `DataTable` tells the tests each table it draws and a cluttered one fails its
  screen's tests (`src/ui/components/screens/tableRule.ts`). The tables over it
  are frozen in `scripts/table-columns-allowlist.json` (58 the day it came in,
  52 once Search Console's 13 lists were made lean the same day),
  which may shrink, never grow: adding an entry is not the fix. The rest of a
  built table's look is on whoever builds it, so look.
- **A page is named by its address, in blue** (Anthony, 2026-12-16, holding Search
  Console's Pages, "AI Agency | Agent Automation Company | Lond…", beside Insights'
  Pages, `/ai-agency/`: "all screens in the app to this standard"). Every table,
  list, chart line, box and tick box that names a page of a website writes its
  address (`pageAddress`), never its title, and a table draws it with
  `PageLinkCell`: small, blue, one line, a link to the page's own screen, the
  title on hover only. The home page is "/", and another website's page keeps
  its website (`rival.co.uk/door-handles/`). It's the table standard for every
  board drawn and every screen built from now on ("we need a rule to make this
  a table standard going forward so other agents when they draw screens use
  this method"). Draw a page with the drawing kit's `PageLinkCell`.
  `npm run check:drawing` fails a board whose Page column shows a title, words
  such as "Home page", or an address that isn't a blue link. See "Tables And
  Search" in `docs/developer/screen-kit.md`; `src/page-names-drift.test.ts`
  fails a page link written by hand in the app.
- **Nothing hidden: everything on a screen opens its detail** (Anthony,
  2026-12-06: "i hate things being hidden - no detail pages, links that go
  nowhere - please remember this too", then "if it goes on a screen we need
  to show the details, always the detail … stop … hiding things"). Every name,
  row, page, keyword, website and figure box opens its detail, and that page
  is drawn on the same canvas and built in the same piece of work. No link to
  `#`, nothing that looks clickable and does nothing, no name shown as plain
  text when it has a page. A figure box opens the list behind its number. On a
  canvas, draw each kind of detail page at least once, say in its title which
  example it shows, and click every link on every board before handing back.
- **One table a page** (Anthony, 2026-12-06, on the Insights Topics canvas,
  where a topic's page stacked its plan over its keywords: "i hate table on
  table on table on the same page", then "remember this"). Draw and build one
  table on a page at most. A second list becomes a chart, a figure box that
  opens it (`Figure`'s `href`), or a page of its own opened from this one.
  Built screens with more than one aren't changed unasked; a redo fixes it.
- **Filters are tick lists** (Anthony, 2026-11-26: "make this a rule - multi
  select drop downs"). A filter that narrows a list is a `TickSelect` beside
  the search box, every choice ticked to start, as Mentions' Show. Never a
  one-choice dropdown with an "all" option, never a row of counts to press,
  and never a count in a filter or a view switch. A picker that shows one
  thing at a time (the dates, which website) stays a `Select`.
  `npm run check:screen-kit` freezes the one-choice filters left in the app
  (`singleFilters`, may shrink, never grow) and `npm run check:drawing`
  refuses one on a board.
- **A chart's lines are picked in a drop-down** (Anthony, 18 December 2026, of
  a conversion's chart with fifteen channels ticked in two rows over it: "Too
  many boxes like this is banned these need to be in a multi select drop
  down"). Tick boxes never stand in a row over a chart, however few. They go
  in one `TickSelect` on the chart's toolbar, named for what its lines are
  ("Channels: Every channel", "Days: Every day", or "Show: Every line"), every
  one ticked to start. Take it from `useSeriesTicks`
  (`src/ui/components/screens/SeriesTicks.tsx`). A chart with one line has no
  menu. A tick column in a table that draws its rows on the chart stays.
  `src/chart-ticks-drift.test.ts` fails a chart that draws its own boxes and
  `npm run check:drawing` refuses them on a board.
- **No view switches** (Anthony, 2026-12-01, on the Local redo canvas: "we
  dont allow these switches - remember this - its a mistake every agent
  makes", then "we dont do switches in charts or tables - we do drop downs").
  A row of buttons that picks one view of a chart, a table or a card
  (`SiteViewSwitch`, `SegmentedChoice` with `size="compact"`) is never drawn
  or built, and neither is one as a choice on a form. Charts and tables use
  drop-downs: a `Select` whose chip says what it shows ("Show: Posts and
  changes"), or a `TickSelect` for a filter. `npm run check:drawing` refuses
  one on a board. Competitor comparison, a competitor's page and Site
  structure still use the switch: changing them waits for Anthony's word.
- **A redraw keeps every chart** (Anthony, 17 December 2026, when All pages'
  lean board had lost "A map of your pages" and "Views each day": "are you
  dropping these charts, as I spend ages designing and getting these to work. We
  cannot lose any charts on the pages"). A board that redraws a page, a lean
  table's included, keeps every chart and figure box today's page has, each
  under its numbered `SectionBar`. Only what the board is about changes. A
  chart comes off only when he asks.
- **A redrawn board loses the copied-from-app mark.** `from-app.mjs` marks
  every board it makes `<!-- copied-from-app -->`, and `check:drawing` lets
  a marked board through, as today's page is what a redraw fixes. A redone
  board built on a copy's frame must take the mark off, or none of the
  checks reads it. That's how the Competitors boards of 1 December 2026
  reached Anthony with switches on them.
- **A table's search sits in a box of its own above the table, with a gap**
  (Anthony, 17 December 2026, on the SEO Reports canvas: inside the table's box
  the search "looks like one table with three rows", so "split the table out
  onto 2 boxes with the gap between them", then "that's the new style - and
  every table should follow this style"). It replaces the rule of 26 November,
  which put the search inside the box. The search, the filters and any view
  switch go in `ControlsBox`: one thin line round it, the search filling it with
  no box of its own, each drop-down a cell split off by an upright line. The
  table's box starts 16px below, its title (if it has one), headings and rows
  inside. `DataTable` draws it so for every table, and its tests fail a search
  inside the table's box. `npm run check:drawing` refuses a board with the
  search inside its table's box. Headings are small capitals on every table,
  and a row that opens a page is opened by the whole row, which ends in an
  arrow, its words plain. `docs/design-system/components/ControlsBox`.
- **A box's name is one line and the line under its number is only the move, on every box on the site**
  (Anthony, 17 December 2026: "there are still a lot of pages that dont use the standard hero box", then "we cant
  have [titles too long] on any box on the site", "this is across the site please"). When the (i) came in, only a
  plain grey line moved into it, and nothing checked the rest: Search Console's keyword screen still said "▼ 6.2
  places worse than the same days last month · Google's own average", and Countries' names were cut ("OUT OF EVERY
  100 CLICK…"). Under the number goes "▲ 4 more" alone; what it's compared with goes in the (i) (`ChangeLine`'s
  `against`, `FigureNote`). A name that doesn't fit at 1,330 is said short, the industry's short name where there is
  one (CTR, KD, Volume, Traffic), with the whole name in the (i) through `about`. Only a name from the client's own
  data (a conversion's name) may be cut, with `nameFromData`. Every screen's tests fail a box that breaks either
  rule (`src/ui/components/screens/figureRule.ts`). `docs/design-system/components/Figure/README.md` has the widths.
- **No count line over a table** (Anthony, 17 December 2026, of "1 website" over
  AI search's list: "i dont want the 1 website line on the table going
  forward"). The footer's "Showing 1-25 of 11,353" says it. `TableBar` draws no
  count, only what else a table needs at its top (a title on a record's screen,
  what it's compared with, its download), and isn't drawn when there's nothing
  else. A screen reader still hears the count change. Never draw "12 keywords"
  or "1 website" over a table, on a board or in the app.
- **Words are Inter, numbers JetBrains Mono.**
- **A chart never grows with the screen** (Anthony, 2026-11-05: "why is this so
  huge on full screen"). Anthony's screen is 3,200 wide. An `<svg>` with a fixed
  `viewBox` and `width="100%"` stretches, words and all: Funnel's chart had 33px
  words there and stood 1,410px tall. Draw in real pixels at the measured width
  (`useElementWidth`), and check a chart at 3,200 wide as well as a laptop's.
  `src/chart-size-drift.test.ts` fails a stretched one.
- **Every chart is as bright as the next** (Anthony, 2026-12-02: "we need the
  app to look the same and consistent across all the pages on the user
  front-end. yes we can have different charts but the brightness needs to be
  similar"). Visibility's bands were painted at 35% and its lone lines sat on a
  45% wash, so its charts read brown beside Search Console's. A chart's bars,
  lines and bands are painted at or near full strength, and how strongly it
  paints comes from `CHART_STRENGTH` in `chartPalette.ts`, never a number of
  its own: `src/chart-brightness-drift.test.ts` fails one. A website and its
  competitors are all solid lines, yours orange and the rest in
  `RIVAL_COLOURS` (no amber beside your orange). A dashed line always means an
  earlier period.
- **One line on a chart means one solid fill under it** (Anthony, 29 October
  2026, and again on 19 December: "all single lines charrts hae to look. like
  this", "they have toi be solid when there is ony 1 line"). The fill is the
  line's own colour, light, the same all the way along and fading out at the
  axis. Copy the Dashboard's Clicks from Google each week. Nothing added to the
  chart may colour part of the fill more strongly, such as the days of a Google
  update. Two or more lines have no fill. `SiteLineChart` draws it
  (`lineShading`), so never fill a line by hand. This was only in the code and
  the screen kit until 19 December, and an agent drew orange patches over it.
- **Every chart has a hover** (Anthony, 2026-11-23: "i want hovers on all
  charts", then 2026-12-06: "every chart needs a hover"). Pointing at a bar,
  a square, a shape, a ring or a small line shows its figures in the app's
  readout (`MouseReadout` or `useHoverReadout` with `ChartTooltipSurface`), or
  in the app's `Tooltip` on a square. The browser's grey `title` label doesn't
  count. A kit part's hover is never a choice a screen can leave off: the
  Dashboard's AI squares, scroll shapes and small lines had none for two
  weeks because `cellTooltips`, `readout` and `hover` were optional. Now
  `DayBars`, `ScrollPages` and `Ring` take theirs by type, `ChannelMap`
  always shows its own, and a `Meter` in parts needs `lit` and `bind`.
  `src/chart-hover-drift.test.ts` fails a Recharts chart with no `Tooltip`, a
  hand-drawn chart with no readout, and a kit chart whose hover is optional.
  It can't spot a bar drawn from plain boxes on one page, so point at every
  chart you build before handing it back.
- **A box's small chart is upright bars, never a line** (Anthony, 18 December
  2026, of an SEO Report's Clarity boxes: "can we make these hero boxes
  vertical bar charts instead of lien graphs", then "Everywhere"). A figure's
  days or months under its number are drawn with the kit's `DayBars`, a bar a
  day, with its hover. The line part, `Sparkline`, was taken out that day and
  its five screens moved to `DayBars`. Draw boards the same way.
- **A chart with a comparison always offers the same period last year**
  (Anthony, 2026-12-15: "every chart that has a comparison needs to have
  the same period last year", then "if a chart has a comparison it needs
  the same period last year"). Compare with offers No comparison, the
  period before and the same dates a year back, named by their dates
  ("November 2025"), on every period the Dates menu offers. That afternoon
  an agent took last year off Insights → Pages along with lists he'd asked
  to remove, and he had never asked for it to go. Never take a comparison
  off as a side effect of other work: ask him first. Where a section
  doesn't keep the figures a year back, that section is strengthened to
  keep them, agreed with him first, with its Google catch-up waiting for
  his go.
  Google Analytics' Overview, Channels, Funnel, Conversions, Services and Visits are the exception (Anthony, 18 December
  2026: "Don't worry about last years dates if it costs more we can remove it"). Holding the same dates a year back for
  every period would ask Google for about 30% more lists every night, so they offer the dates before only. A page's own
  "Visits by channel" keeps last year, from figures already held.
- **A part not in the kit** is new to the screen kit: name it to Anthony
  before drawing it.

## Project Guardrails

- **Reuse before you build. Look first, every time.** Before writing a
  component, a hook, a helper or a Convex service, find out whether one already
  exists and use it. This is the rule most easily broken by accident, because a
  fresh file always compiles and a duplicate never announces itself — it just
  drifts from the original a token at a time until the two behave differently
  and nobody knows which is right.

  Where to look, in this order:
  - **Screens and UI**: `src/ui/components/screens/` is the kit — table, modal,
    headers, fields, pills, save controls, pagination. `docs/developer/screen-kit.md`
    lists every part. Genuinely admin-only pieces live in
    `src/app/(dashboard)/admin/_components/`.
  - **Hooks**: `src/hooks/` — `useServerPagedTable` for a paged list,
    `useAdminAction` for any admin write, `useDebounce` for a search box.
  - **Shared logic**: `src/lib/` for dates, formatting and the rest;
    `convex/adminQueryService.ts` for search, slicing and pagination on the
    backend; `convex/utils/` for validators and row shapes.

  If the existing part nearly fits, extend it rather than forking it, and say in
  a comment what the extension is for. If it genuinely does not fit, give the new
  thing a name that says what it adds — `RunStatusPill`, not a second
  `StatusPill` — and render the shared part inside it. `npm run check:screen-kit`
  already fails a component declared under a name the kit exports, which is the
  machine-checkable corner of this rule; the rest is on whoever is writing.

  Three copies of a thing is the signal to stop and share it. When you do, move
  the shared version to the narrowest folder both callers can reach — not
  automatically into the kit, which is for parts every screen may want.

- **Layouts are fluid. Do not put a fixed width on a layout.** The dashboard
  shell (`FluidWorkspace`) owns the scrollable column and its padding, and
  everything inside fills it. A `max-w-*` on a card, a section or a page wrapper
  leaves half a wide screen empty and is the most common way a new screen stops
  matching the ones beside it.

  The two sanctioned uses of `max-w-*` are both about the *content*, never the
  container: on a paragraph, where a long line is genuinely harder to read
  (`max-w-2xl` on prose), and on a single control that would look broken
  stretched across a monitor — a date picker, a short select. Put two such
  controls side by side in a responsive grid rather than stacking them down a
  narrow column. `ApprovalExpirySection` is the screen to copy.

- Keep English and Italian locale dictionaries in parity: `messages/en.json` and `messages/it.json`.
- **Hakken's reading age is 12. Write every line and paragraph at 12 or under**
  (Anthony, 2026-12-06: "hakken's standard is 12 years old this is not mine,
  this is hakken's, i can never get any agent to remember this"). It's the
  product's standard, not Anthony's own aim. Measure every paragraph with
  `readingAge` (`scripts/reading-age.mjs`) before anyone sees it. 14 is only
  the line the checks below enforce, never the target.
- **Words a client reads are measured, and the checks fail them over 14** (Anthony,
  2026-11-06: "i asked for a reading age of 14"). `npm run check:reading`, inside
  `check:guards`, reads `messages/en.json` and fails a line of 8 words or more
  over 14 (Flesch-Kincaid, `scripts/reading-age.mjs`). `npm run check:drawing`
  fails the same on a board, unless it's a copy of today's page from the app. The
  lines over 14 the day it came in are frozen in
  `scripts/reading-age-allowlist.json`, which may shrink, never grow. It leaves out
  the platform's own admin screens and anything under 8 words, and it only
  measures long words and long sentences, so passing doesn't mean the words are
  right. How a screen should sound comes from the screens redone with Anthony:
  short plain lines about people and Google. None of their 238 sentences says
  Hakken. The rest of the style is in
  [docs/developer/writing-guide.md](docs/developer/writing-guide.md), and
  `npm run check:words` holds the parts a machine can check.
- Do not use native browser dialogs (`alert`, `confirm`, `prompt`) in app UI. Use in-app feedback or the existing `HakkenModal` patterns.
- **A pop-up is only for a yes or a no** (Anthony, 2026-10-01, said before and
  forgotten): confirming a delete, discarding changes, approving. Anything with
  fields — creating or editing a record, an article, a setting — is its own
  page, opened from its list, never a `HakkenModal`. Admin → Content's editors
  are the pattern (`admin/content/_components/ContentEditPage.tsx`).
- **People write content once, in English; the machine translates it**
  (Anthony, 2026-10-01). Hakken may be read in 10 to 15 languages, so never
  build a field per language ("Title in Italian"), and never make publishing
  wait for a person to write each one. Store the English and let the
  Translator write the rest (`convex/contentTranslation.ts`; the languages are
  `convex/utils/contentLanguages.ts`). This is about what people write; the
  screens' own wording stays in `messages/<language>.json`.
- Administrative tables and feeds should use 15 rows per page unless a specific product requirement says otherwise.
  The client's Sites tables (`/app/sites`) are that requirement (Anthony,
  2026-09-25): numbered pages like Ahrefs', a choice of 25, 50, 75 or 100 rows
  opening at 25 and remembered per page, and an exact total on every table.
  Build a Sites table on `useSitePager` (a list sent whole) or the Sites
  server pager, never on `TABLE_PAGE_SIZE`. See
  `docs/plans/active/sites-table-pages-plan.md`; `src/pagination-drift.test.ts`
  holds both rules.
- Every Sites table sorts by its headings, the same way (Anthony,
  2026-09-26): the best first, again for the other way, over the whole list,
  blanks last. Never a sort dropdown, never only the rows on screen. Server
  lists take `sort` and `direction` (`listOrder`), screens use `useSiteSort` or
  `useSiteSortedList`, and the one rule is `convex/utils/sortOrder.ts`. See
  `docs/plans/active/sites-table-sorting-plan.md`;
  `src/pagination-drift.test.ts` fails a table that drifts.
- Read `docs/developer/screen-kit.md` before building or restyling any screen,
  and copy an existing screen that already does it — Subscription Plans and
  Manage Companies are the reference list screens. Do not infer a layout from
  the screen in front of you: a list screen is assembled in one order — title
  and description, an explanation box if needed, the table with its search box
  inside its box (since 2026-11-26, above), its footer, then save controls —
  and the page's title goes above the table, never inside it via `cardHeader`. Take the parts whole: `DataTable` for a
  list, `PageHeader` / `DetailHeader` / `DetailLayout` for the title,
  `Checkbox` for a tick box, `Field` for a text field, `Button` for a button,
  `SaveAction` / `SaveError` for saving. `npm run check:guards` fails on eight
  kinds of drift here, including a table with no header above it, and the
  allowlist in `scripts/screen-kit-allowlist.json` may shrink, never grow —
  adding an entry is not the fix. If the standard genuinely does not cover the
  case, add the rule and write it down rather than deciding by eye; that gap is
  what produced the 2026-08-22 Features rebuild.
- Every screen wears a header, and which one is decided by what the page is, not
  by how it looks:
  - **A top-level page** (opens from the sidebar): `PageHeader` with `divider`.
  - **A tabbed section** (companies, agents, System Settings): `DetailLayout`,
    which draws title, rule and tab strip itself — never draw that rule
    separately.
  - **A page inside such a section** (a tab's own content): its own `PageHeader`
    with **no** `divider` — the section's `DetailLayout` already drew the rule,
    and a second one reads as two headers. Company Dashboard, Calls and Features
    are the examples to copy.
  - **A record-level page** (a rule editor, a script, a schedule, a document):
    `DetailHeader`, which puts a quiet back row on its own line above the title
    block, with status pills under the description via `pills`, never woven into
    the title row.

  At most one brand-orange action per page: orange means "this page's action" and
  nothing else, so filters, pickers and secondary buttons stay quiet grey, and a
  page with two orange buttons has no primary action. `PagePrimaryAction` is the
  shared one and removes itself for a read-only viewer rather than greying out;
  most screens still use `WriteButton` with their own classes, so match the
  screen you are working in rather than converting it in passing. Never
  hand-write an `<h1>` in a screen and never hand-write
  `border-b border-border-dim pb-6` — the header components own the title recipe
  and that line, and the build refuses both. Full detail in
  `docs/developer/screen-kit.md` under "Headers".
- **Respect Google's quotas** (Anthony, 2026-10-14, after an agent used up
  ronins.co.uk's Google Analytics allowance: "please also respect google
  quotas"). Google Analytics allows each property 14,000 tokens an hour from
  Hakken, 40,000 an hour in all, 200,000 a day and 10 asks at once. Before
  any run, fill or test that asks Google, read the allowance left
  (`returnPropertyQuota`), work out what the run will cost, and keep a fifth
  of the hour and the day in hand. Never retry a quota refusal in a loop:
  stop, and start again when the allowance comes back. A fill or backfill
  goes in pieces spread over hours, never all at once. Search Console and
  every other Google API follow the same rule with their own limits.
- **Google Analytics' figures come in overnight, and only Live asks while someone's on the page** (Anthony, 18 December
  2026: "everything would come in overnight not on demand"; of Live, "we need to keep this"). Custom dates came off the
  section's Dates menu ("lets remove this from this section for now"), and who converted after an event moved to the nightly
  run ("move to overnight"). `src/analytics-asks-drift.test.ts` fails a screen that asks for anything else.
- **No queue waits on a person to press a button** (Anthony, 2026-10-05:
  "this is not a SaaS if we have to babysit this each time"). Work that stops
  at a time limit hands itself on — the DataForSEO Collector's run is one
  continuous send in steps, each booking the next and a watch past the
  longest an action lives (`convex/seoCollectorRun.ts`) — and only what a
  person must fix stops it, saying what to do. A limit is per thing (per
  website, per day), never per run, and a run is judged alive by its last
  step, never its start (`convex/roleRuns.ts`). Never "fix" a stall with a
  retry the person sees. See `docs/plans/active/collection-progress-plan.md`.
- **No hidden limits in Insights** (Anthony, 2026-12-11: "why these fuckign caps taht are hidden", "all the fuckign
  time hidden"). A number that limits what's bought, read, given to an agent, kept or waited for is a named constant,
  listed in its plan's "Every limit" section and put to him with a real example before it's built. A list at the end of
  a long report doesn't count. `src/insights-limits-drift.test.ts` fails a limit in Insights code that no plan lists,
  and a bare number in a `.take(…)` or `.slice(0, …)`. The 233 there the day it came in are frozen in
  `scripts/insights-limits-allowlist.json`, which may shrink, never grow.
- **Advice only through the eye** (Anthony, 2026-12-12: "what to do should never exist on the page, its an ask hakken
  task only", "so we dont pay upfront for it its always on demand and cached", "no advice on screens on the user
  frontend only through the eye", then "Just remove them from all the pages and wire into the eye"). No screen in the
  client's app shows advice: no What to do, What to do first, What the page needs, What to change, next steps, fix
  lines, suggested replies or "what it means for you", whether AI writes it or code words it. Advice is written only
  when someone presses the eye on that page, and the answer is saved, so pressing again is free while it's kept. No
  build, run or schedule writes advice in advance. Figures, tables, charts and lists of what was found stay on the
  page. `src/advice-on-screens-drift.test.ts` fails a screen that shows advice and a run that writes it. The plan is
  `docs/plans/active/advice-in-ask-hakken-2026-12-12.md`.
- Preserve tenant isolation in Convex queries and mutations. Scope non-super-admin access by company.
- A company's tracked Google searches and AI questions are its own
  (Anthony, 2026-09-25; `docs/plans/active/private-tracking-lists-plan.md`).
  Read them only through `convex/holdLists.ts`, by the company's hold, never
  by website, search or question; buying stays shared.
  `convex/websiteTenancyGuard.test.ts` fails a read that goes round it.
  What the answers to a list said is counted as they are filed, per list
  (`convex/siteListAi.ts`): a Sites screen reads the list's rows, never a row
  per question and engine (`docs/plans/active/sites-ai-list-summaries-plan.md`).
- Mutations that manage users must prevent privilege escalation. Admins must not create, edit, or delete super-admin privileges.
- Resolve AI model choices from stored configuration instead of hardcoding model literals in runtime paths.
- Never hardcode colours in dashboard UI. No raw Tailwind palette classes
  (`text-red-500`, `bg-amber-500/10`, …) and no hex in class strings
  (`text-[#10b981]`) — use the theme tokens (`success`, `destructive`,
  `warning`, `info`, `brand`, `background`, `card`, `sidebar`, `foreground`,
  `secondary`, `muted`, `hover`, `border-dim`) and the `StatusPill` /
  `toneForStatus` atoms in `src/ui/components/screens/` for status colouring. The ratchet
  test `src/theme-drift.test.ts` fails any change that raises the hardcoded
  count; when you remove hardcoded colours, lower its baseline in the same
  commit. Do not add a new local `getStatusColor`-style helper — extend
  `src/ui/components/screens/statusTone.ts` instead. Sanctioned exceptions: the public
  site's own palette, `movementPalette.ts`, `chartPalette.ts`. See
  `docs/plans/active/theme-compliance-plan.md`.
- **No pills** (Anthony, 2026-09-29: "a give away it's AI designed"). A status
  is a `StatusLabel` — a small line icon in the status's colour, then plain
  words, no box, fill, border or rounded ends; a kind (a category, a count) is
  a `TagLabel`, plain grey words. Both in `src/ui/components/screens/`. Never
  draw a rounded, tinted chip and never name a part `…Pill`, `…Badge` or
  `…Chip`: `npm run check:guards` fails both. He is red/green colour blind, so
  the icon's shape and the words carry the meaning, never the colour alone.
  See "Status Labels" in `docs/developer/screen-kit.md`.
- Avoid committing generated reports, build output, local caches, or scratch artifacts.

## Code Quality Priorities

1. Turn drift checks into automated tests or scripts so future regressions are caught before review.
2. Promote cleaned lint categories back to hard errors now that `npm run lint:all` is clean.
3. Extract repeated admin table/search/pagination structure outside the frozen movement demo.
4. Consolidate app feedback banners, confirmation flows, and empty/error states into shared UI primitives.
5. Add Convex auth helper functions for common `requireUser`, `requireAdmin`, and `requireSuperAdmin` patterns.
6. Normalize Convex error handling and typed row contracts in admin and AI surfaces.
7. Continue splitting workflow editor/runtime types and helpers, but leave movement demo code alone.
8. Add regression tests for auth redirects, locale parity, no-native-dialog drift, and 15-row admin pagination.

See `docs/developer/future-agent-maintenance-plan.md` for the fuller plan.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
