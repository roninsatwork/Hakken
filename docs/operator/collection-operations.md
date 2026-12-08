---
product: Hakken
documentation_type: operator runbook
feature_area: collection and saved-chain operations
audience: operators
source_repository: roninsatwork/Hakken
source_path: docs/operator/collection-operations.md
last_reviewed: '2026-12-07T12:14:45+00:00'
reviewed_against: current implementation
status: Needs review
---
# Data Collection Operations

> **Product:** Hakken · **Document type:** operator runbook · **Feature area:** collection and saved-chain operations
> **Reviewed:** 7 December 2026, 12:14:45 GMT (Europe/London)
> **Source path:** `docs/operator/collection-operations.md` · **Status:** Needs review


## Inspect before starting more work

This runbook explains how to interpret collection progress. It does not grant
permission to run an agent, increase spend or call a live
provider. Those operations can buy data and require authorization for their
actual scope. The weekly documentation task authorizes reading repository
source only. No live service or queue was inspected for this guide.

Start with the company's collection/run pages under
`/admin/companies/[id]/websites/runs` and the platform collection/cost area
under `/admin/websites`. Compare the selected company and website with the
run's objective, latest timeline entry, pending requests and recorded reason
for stopping. Read the most recent progress, not only the original start time.
A long-running collection can be healthy while its scheduled steps continue.

The DataForSEO Planner fills the request queue; the Collector sends requests
and records cost. These are plain-code roles, identified by role keys rather
than editable agent names. Plain code does not mean free collection: supplier
requests can incur charges. The current Planner uses scheduled monthly collection. The former Test mode
that planned every website on each run has been removed from this path.

## Interpret common states

- **Queued or waiting:** work exists but is not yet due, is waiting for a
  scheduled step, or has reached the day's spending ceiling. Check its reason
  and next timing before assuming a stall.
- **Sending:** the Collector works through multiple steps. A step time limit
  hands work on; it is not a requirement for somebody to press Run again.
- **Submitted:** a supplier task can be accepted while its result is still
  pending. This is different from ready data filed for screens to read.
- **Ready:** the request returned; dependent filing or summary work can still
  have its own progress. A planned collection line alone is not proof of
  successful acquisition.
- **Failed or uncertain:** read the exact cause. A provider send whose response
  was lost must not be blindly repeated: the first send may have been charged.

The Collector has a per-website collection allowance and a whole-platform
ceiling for a UK day. A request that would exceed its website allowance is
not bought and the remaining queue can continue; reaching the daily ceiling
holds further work. Expected-price checks guide admission, so these controls
are not a provider invoice reconciliation or a guarantee of a precise final
bill. Record actual returned costs separately from estimates.

## Recovery and provider boundaries

DataForSEO has a step watch plus an hourly fallback for overdue unsent work.
Other website collectors use a shared watched-chain service that records
progress and resumes a worker stopped by the platform. Repeated failures can
make a job run in smaller pieces, skip a failing piece with an explanation,
or close the chain. A completed run with a skip needs its summary read; it
must not be reported as complete source coverage.

Google Analytics quota waits are expected: work can wait for allowance and
continue within its 22-hour run budget. Search Console has its own paced fill
and bounded busy waits. Bing has its own transport and weekly-data behavior.
Do not use one provider's quota or retention policy for all collectors.
Use the [Analytics](../developer/google-analytics.md),
[Search Console](../developer/search-console.md) and
[Bing](../developer/bing-webmaster.md) guides for those boundaries.

Before proposing a paid retry or a Google fill, identify the unfinished scope,
existing provider task/reference, allowance remaining and expected cost.
Do not clear queue rows, erase failure evidence or change limits just to make
a run look complete. Escalate an account refusal, missing credentials or
ambiguous send with its run/request identifiers and sanitized reason.
Never include provider secrets in a report.

For retained supplier data, reuse [DataForSEO Data Kept](./dataforseo-data-kept.md).
For implementation, see [Data Collection Operations](../developer/collection-operations.md).
Those retention descriptions and local tests are not evidence of a deployed
collection, live cutover completion or supplier acceptance.

## Retired Insights and structure chains

Availability and dispatch were checked on the review date above. The older
`INSIGHTS` and `STRUCTURE` chains no longer run the analysis described in the
[earlier Insights guide](../developer/insights-findings.md). In
`convex/collectionSteps.ts:stepFunction`, both dispatch to
`insightsRetired.retiredStep`. That mutation reads at most 200 open bookings
from `collectionSteps.by_open_booked` and closes matching retired chains with
a reason. This bounded read is not proof that every old booking has closed.
Do not restart an old chain to produce a weekly report.

`insightsRetired.closeRetiredRun` marks an agent run started, then finishes it
with SUCCESS and a summary explaining the removal. Here SUCCESS means the
retirement handler finished; it does not mean an analysis or report was
produced. The Insights specialists still write for the eye. Saved tables
remain. New Topical Authority code in the working tree needs a separate
review; these retired-chain rules do not describe that new pipeline.
No queue or live run was inspected or changed. Other recovery sections in
this runbook have not been fully revalidated.

## Monthly website collection: current local changes

This schedule slice was checked against the working tree on the date above.
Some source changes are uncommitted. This is evidence of local implementation,
not proof that a deployment has adopted these settings. Older recovery and
provider details above retain their earlier review scope and need another
source pass; the runbook therefore remains Needs review.

The company schedule page at `/admin/companies/[id]/websites/schedules` lists
collection settings. Each website's Schedules page holds its own monthly day.
The current card in `SiteSchedule.tsx` uses days 1 to 28. The shared
`convex/utils/collectionDay.ts` helper writes a monthly recurring interval at
00:00 in `Europe/London`. That is when the website becomes due, rather than a
promise that supplier data will arrive at midnight. The Planner's scheduled
run still has to open the work, and the Collector still has to send it.

A tracked website paired with an owned website follows that website's turn.
It is skipped as a separate planning target to avoid planning it twice. An
unpaired tracked website can collect on its own settings. Check the pairing
before treating a missing separate collection as a fault. The company-level
next date is the soonest website date among the holdings examined, rather
than a separate promise to collect every website together.

`seoCollectionDue.ts:companyCollectionState` examines at most 50 holdings for
that displayed next date. The Planner's `companyHasWorkDue` checks up to 100
holdings with a 2,000-read budget. If it cannot finish the check within those
bounds, it treats the company as due and lets website planning decide what
is needed. A company run can therefore open without proving every website
needs fresh data. Do not use the displayed next date as a full large-company
audit.

The due check reads up to 50 recent cycle lines for each website. It uses the
newest cycle and treats a pull whose status is not FAILED as collected or
still coming. It does not require every request to have finished successfully.
If all examined pulls in that cycle failed, the helper returns no collected
time. Check individual results when explaining missing figures.

The former one-off Collect now path has been removed from the current local
source. Do not follow older instructions that rely on that button. The
Planner and Collector still have their own agent run controls; those are
operations that can create or send paid work and are outside a documentation
review. No replacement recovery action was exercised here.

`seoScheduleService.ts` contains conversion helpers for company schedules and
website days. They preserve a monthly day where available, default to day 1,
and clamp the day to 28. The existence of these helpers does not prove saved
records have been converted. This review did not run a migration or inspect
live records. Before a separate operational change, establish the deployed
version and saved schedule state through an authorized review.

Evidence for this slice is `convex/utils/collectionDay.ts`,
`convex/seoScheduleService.ts:asMonthlyCollection`,
`convex/seoCollectionDue.ts:companyHasWorkDue/companyCollectionState`,
`convex/seoAgentRuns.ts:runSeoRoleNow`, and the admin website
`SiteSchedule.tsx` component. Related schedule and collection tests were located;
they were not executed by this documentation pass.
