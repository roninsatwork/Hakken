# Swap one AI model for another, 2026-12-19

**Status, 2026-12-19:** built on Anthony's "go, write the plan and build the swap", and on the dev backend. Committed to dev on his "let's commit and push to dev".
Tried in his Chrome with one job, Title, moved to Helium and undone, twice. Every model on dev is as it was. The full
check passes: 12,112 tests.

Drawn in full: https://claude.ai/artifact/63ecNbMbaJsH7bUQZG3VCX. The boards and their source are in `docs/plans/assets/swap-a-model/`.

## What Anthony said

- "have a way of cahngign teh defajults better than adjustign all the drop downs", then "a swap x model for y model and it does it for us" (19 December 2026)
- Of thinking levels, the same day: "the thinking levels should stay the same we are just switching models" (typing tidied)
- "go, write the plan and build the swap"

The rest is the writer's advice, drawn on the canvas he read before he said go.

## The problem

Admin → Artificial Intelligence → Models → Defaults has a drop-down for each of 14 jobs. Five agents also have a model of their own, each set on
the agent's own page. Moving from one model to another means changing every one by hand, and it's easy to miss one.

## What gets built

1. **Model defaults** gets one main button, Swap a model. The table goes lean: Job with its (i), Model, Price in, Price out. "Use one model for
   every job" comes off the bottom. A model's own page keeps its Set as default.
2. **Swap a model**, a page of its own: the model to swap, the model to use instead, what each costs, and a ticked list of everything that uses
   the old one. Untick a row to leave it.
3. **A yes or no** before anything changes.
4. **Undo** on Model defaults afterwards.

## The rules

- **Only the model changes.** No thinking level, prompt or limit is touched, on a job or an agent.
- **What's listed:** the platform's jobs, a company's own choice for a job, and an agent with a model of its own. An agent with none follows
  its job, so it changes when the job does and isn't listed.
- **The new model** has to be switched on, with its provider, and have a price. A job it can't do is listed, can't be ticked and says so.
- **Embedding is never listed.** A new model there would mean reading every document again.
- **The old model stays switched on.**
- **Undo** puts the old model back only where the new one is still set. Anything changed by hand since stays as it was left.
- **An old model that's switched off** can still be swapped away from. The page then says what Undo needs, and Undo isn't offered until it's on.
- **One yes is one swap.** The question holds what was agreed, so a second click can't move anything else. A fresh audit found that it could.
- **Super admins only.** Every swap and undo goes in the audit log, with what moved.
- **Nothing runs by itself.** A swap happens when the button is pressed, and at no other time.

## What it leaves alone

- **Saved agent versions.** They record what an agent used at the time.
- **The platform's fallback model** (`aiModels.isDefault`), used only when a job has no working model set. It's changed on a model's own page.
- **The eye's checks.** They pick the decision model by itself, not from a default (`seesJudgeModelInternal`).

## Every limit

| Limit | Amount | Why |
|---|---|---|
| How long Undo is offered | 7 days, or until the next swap (`MODEL_SWAP_UNDO_DAYS`) | Long enough to try a model for a week. After that, swap back the same way |
| Agents read for the list | 500 (`AGENT_CATALOG_LIMIT`, the Agents page's own) | There are 45 today |
| Job choices read for the list | 500 (`DEFAULT_ROWS_READ`) | There are 12 today, all the platform's |

## Helium

Already on dev. Another agent added it, tested it and moved Ask Hakken to it the same day
(`helium-against-hydrogen-test-2026-12-19.md`). The eye stays on Neon and the other jobs on Hydrogen, on Anthony's word. This build swaps nothing.

## Days

| Part | Man-days |
|---|---|
| Plan | 0.25 |
| The swap and Undo | 1.5 |
| The screens | 1.5 |
| The words, English and Italian, with a fresh read | 0.5 |
| Tests and a check in his Chrome | 1 |
| **Total** | **4.75** |

## Where it differs from the canvas

- **For** starts on Choose a model, so the new model is always the person's own choice.
- The yes or no says how long Undo lasts. The canvas said the old model stays switched on.
- An agent's name on the list opens that agent.
- The line under Model defaults no longer says a workflow can pick its own model. Its agents can, but a workflow has no model of its own.
