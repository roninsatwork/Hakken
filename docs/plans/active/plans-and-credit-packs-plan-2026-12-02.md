# Plans and credit packs: build plan

**Status:** Approved to build on 2 December 2026 (Anthony: "yes build this"). Building on `dev`.
**Drawn on:** the canvas "Plans and credits" (https://claude.ai/artifact/NdhshHretcJaHUY6xJ6YEe), version 5. The boards are saved in `docs/plans/assets/plans-and-credit-packs/`.

## What was agreed

Anthony, 2 December 2026:

- "We need to charge for the core platform to cover storage costs and processing costs. Then we need to charge credits based for the transactions."
- £150 a month covers Google Analytics, Search Console, Bing and Clarity: storing, collecting and reading their data. "data for seo is credit based", as is every press and question.
- "Credits bought on top", at 5p each, in three packs: £25 for 500, £50 for 1,000 and £100 for 2,000.
- "i will be invoicing the clients manually as part of the MVP each month." Stripe stays switched off.
- "credits packs are applied monthly automatically. We need a way to select on the company the pack they get."
- A yes to a one-off extra pack for a company that runs out before the 1st.

This supersedes the £200 plan with 10,000 credits a month in `usage-credits-plan.md` (decision 1), for companies on a plan.

## How it works

- A super admin puts a company on a plan and picks its monthly pack (none, £25, £50 or £100) on the company's new **Plan and credits** tab.
- The pack's credits are added on the 1st of each month. A company put on a plan mid-month gets that month's pack straight away. Credits last 12 months from the day they're added, and the oldest are used first.
- An **extra pack** is a one-off on top, added from the same tab. It goes on the next month's invoice.
- A client sees their pack on **Usage → Credits** and can ask for a different monthly pack (from the next 1st) or an extra pack. Every super admin is told in the bell, and the company's tab shows the request until it's done.
- **Invoices** (Admin → Settings) lists what goes on each company's invoice for a month: its plan, its pack and the extras added the month before, with a tick once it's sent and a CSV download.
- **When credits run out, work that uses credits stops** until the next pack comes.

### Companies with no plan

A company with no plan keeps today's free monthly credits (the platform's 10,000) and is never stopped. That is how every company stands on dev today, so nothing changes for any of them until a super admin puts it on a plan. Each company moves over when it's put on a plan. Credit prices loses its "Credits a month" box as drawn, and the setting it held stays only as the allowance for companies with no plan.

## The screens, as drawn

| Board | Where | What changes |
|---|---|---|
| Plans | Admin → Settings → Plans | A lean table: Plan, A month, Features, Companies, Status. Each row opens its own page. |
| A plan | `/admin/settings/plans/[id]`, `/admin/settings/plans/new` | Name, price a month and the features it switches on, as a page instead of today's pop-up. |
| Credit packs | Admin → Settings → Credit packs | Each pack's price and credits, at 5p a credit. |
| Invoices | Admin → Settings → Invoices | A month's invoices, as above. |
| Plan and credits | Admin → a company → Plan and credits | The request notice, Left now, Used last month, Monthly pack, the plan and pack pickers, and each month's credits. |
| Add an extra pack | `/admin/companies/[id]/plan/extra` | Pick the pack, see the new total, add it. |
| Usage | `/app/usage` | Next month's free credits box goes; Left now says when more come; Your monthly pack; a warning when credits run low. |
| Credits | `/app/usage/credits`, in Usage's menu | Your monthly pack and asking for another, an extra pack, and each month's credits. |
| Billing | `/app/settings/billing` | With Stripe off: your plan, your pack, when your next invoice comes. |

Also: a company's Overview tab loses the plan picker and the old message limit; the Statement and a charge's page call bought credits packs.

## Size

About 7 developer days: the record and its jobs 2, stopping at zero 1, the admin screens 1.5, the company tab and extra pack 1, the client screens 1, words, tests and the full check 0.5.

## Built

Built on `dev` on 2 December 2026, the day it was approved. Nothing is committed or pushed.

**The record** (`convex/creditSchema.ts`, `convex/creditLedger.ts`, `convex/creditPacks.ts`):

- New tables: `creditPacks` (the packs, written from `DEFAULT_CREDIT_PACKS` by the hourly `credit-ledger-sweep` the first time it runs), `companyCreditPacks` (each company's monthly pack), `creditPackRequests` (a client's ask, open until acted on) and `companyInvoices` (each company's plan and pack as its month started, and whether the invoice was sent). Batches gain the sources `pack` and `extra`, with the pack and its price.
- `ensurePlanBatch` starts a company on a plan's month with its pack instead of plan credits, at the first charge or the hourly sweep, whichever comes first. A company put on a plan mid-month gets that month's pack straight away, and its remaining allowance credits end, written off as their own line. A pack changed after the month's pack came starts on the 1st. What ran over is taken from the next pack.
- Extra packs last 12 months from the day they're added and go on the next month's invoice, read from their batches.
- `creditsRanOut` stops work that uses credits for a company on a plan with none left: the scheduled collection (it waits, as "not due"), keyword research, Ask Hakken (after the message limit), MCP questions (HTTP 402) and Hakken tasks' alerts and reports. The eye and Ask AI assistants already stopped at zero. A company with no plan keeps the monthly allowance and is never stopped by this.
- Tests: `convex/creditPacks.test.ts` (10). `convex/creditPricesAdmin.test.ts` changed: a company on a plan's plan batch is no longer raised.

**The screens**, built from the screen kit to the boards:

- Admin → Settings → Plans: a lean table, each row opening its page; `plans/new` and `plans/[id]` replace the pop-up (`PlanDialogs.tsx` deleted). A plan's features are the four modules plans switch on today (Tasks, Calls, Reception, the wiki); see "Not as drawn".
- Admin → Settings → Credit packs and Invoices, in the Settings menu after Credit prices. Credit prices loses its Credits a month box.
- A company's Plan and credits tab (after Features) and its Add an extra pack page. The Overview tab loses its plan picker and its Subscription & Billing box.
- Usage: a Credits item in its menu and page; on the Overview, Left now, when more come, Your monthly pack, and a warning under 30% of a monthly pack or at zero. The Statement and a charge's page name monthly and extra packs.
- Settings → Billing, with Stripe off: the plan, the pack and when the next invoice comes.
- Words in English and Italian; `check:words` and `check:reading` pass. Approved looks refreshed: Credit prices (the box gone) and a company's Hakken tasks (the new tab).

**Checked.** `npm run check` passed on 2 December 2026: guards, look, lint, the type check and all 10,685 tests, none over the speed line. Every new line of words had a fresh read; the faults it found were fixed (a pack named with its year on the Statement, and a company with no pack told to ask for one rather than promised credits on the 1st). Each new page was opened in Anthony's Chrome on dev. Coverage, the browser smoke tests and the build run when it's pushed (`.husky/pre-push`).

**Not as drawn, knowingly**

- A plan's page ticks the four modules a plan can switch on, not every menu feature as drawn. Plans don't control the Features switches today; making them do so is a change of its own.
- The Usage warning shows under 30% of a monthly pack, the share the approved board shows (144 of 500).
