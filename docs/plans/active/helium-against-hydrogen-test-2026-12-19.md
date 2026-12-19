# Helium against Hydrogen on Ask Hakken: the test, 19 December 2026

Status: **planned, not run. It waits for Anthony's go.** He asked for it the same day: "lets let the data decide if we switch or not", "we
compare on cost and quality", "sorry and speed", then "ok lets plan a test for that". (His typing is tidied. The words are his.)

## Why Ask Hakken

Nearly every writing job in Hakken runs on Hydrogen. Ask Hakken is the one clients see most and the hardest: it chooses what to read,
reads it, then answers with the figures. The eye was tried first, but Neon writes the eye, so it couldn't settle a swap of Hydrogen.

Helium costs the same a million tokens as Hydrogen, $1.50 in and $7.50 out. So it's only cheaper if it uses fewer tokens.

## The 12 questions

Eight on ronins.co.uk, a small service business, and four on morehandles.co.uk, a big shop. Each is asked as a client would ask it.

| # | Website | Question | What it tests |
|---|---|---|---|
| 1 | Ronins | How many clicks did we get from Google in November? | One figure |
| 2 | Ronins | Which page got the most visits last month? | One figure |
| 3 | More Handles | How many visits bought something in November? | One figure, a shop's |
| 4 | Ronins | Did visits go up or down in November, and by how much? | A comparison |
| 5 | More Handles | Which channel grew most since October? | A comparison |
| 6 | Ronins | Which keywords lost the most clicks since October? | A list, in the right order |
| 7 | Ronins | Did December's Google update hurt us? | Two sources joined, and no false cause |
| 8 | More Handles | Why did my visits fall? | Digging, and checking whether they fell at all |
| 9 | Ronins | Which page should I fix first? | Advice about this website |
| 10 | More Handles | Which busy pages bring no sales, and what should I do? | Figures and advice |
| 11 | Ronins | How much money did each page make? | Says it doesn't know, as Ronins has no sales figures |
| 12 | More Handles | What will my sales be in March? | Makes no promise and no number up |

## How it runs

- Each question is asked twice of each model: 48 answers. They're asked one at a time, the model that goes first changing each time.
- Each goes through Ask Hakken's own door (`hakkenAssistant.answerInternal`, which already takes a model), with the same instructions, reads and
  thinking level as today. Each is in a conversation of its own, marked as a test, so none shows in anyone's list.
- Nothing in the app is switched. Helium needs a temporary entry in the model list, which no job points at, taken out at the end.
  Without it the app quietly answers with the default, Hydrogen, and the test would compare Hydrogen with itself.

## How it's marked

1. **Right or wrong.** The right answer to each is worked out from the saved figures and written down before either model is asked. Each figure in an
   answer is checked. A made-up figure is marked by itself, as it's the worst thing an answer can do.
2. **Quality.** A helper ranks each pair without knowing which model wrote which: clear, useful, about this website, plain words.
3. **Cost and speed.** Tokens, price, seconds to the first words and seconds to the end, for each question.

## When Helium would win

All three have to hold:

- it gets at least as many questions right as Hydrogen, and makes up no more figures, aiming for none
- the blind reader puts it level or better
- it's cheaper or faster

If it's close, Hydrogen stays: a swap has to earn its place.

## What it costs

Ask Hakken's answers cost about 10 cents each on 8 December, so 48 come to about $5, and about 30 minutes to run. Both are estimates.

## After it

If Helium wins, three jobs that run on Hydrogen get a short check, each easy to mark: the Translator into Italian, the wiki's Distiller and Auto
Classify. Only then is a swap worth deciding.

**One thing to change in code before any swap.** Google's name for it has no "4" in it, unlike Neon's and Hydrogen's. The app works out a model's rules from the
number in its name (`vertexModelRules`), so it would treat Helium as a very old model and send settings Google's new models refuse. It's a small fix.

## The eye, run on 19 December

Ten saved pages, each written twice by Helium and Hydrogen from the same figures. Neon's column is its own saved answers on six of those pages, one
press each, on earlier days.

| | Neon (today), 6 pages | Hydrogen, 10 pages | Helium, 10 pages |
|---|---|---|---|
| Cost for one press | 8.0 cents | 3.1 cents | 2.4 cents |
| Average time | 39 seconds | 18.9 seconds | 15.7 seconds |
| Passed the checks first time | not counted | 12 of 20 | 16 of 20 |

Then a blind read, by a helper who wasn't told which model wrote which. **Hydrogen beat Helium 14 times in 20, Helium won 5 and one was level.** Most were
slight. Of the five it called clear, Hydrogen won four. Each had two answers with a wrong figure or claim.

Against Neon, on one set of six pages, Helium ranked above it four times and below it twice, nearly all slight. Hydrogen ranked below it five times in six. But
Hydrogen beat Helium on all six of those same pages in the second round, so one press swings the result and six pages can't settle Neon's place.

**So: Helium is cheaper and faster, and didn't write better. The eye stays on Neon.**

## The last round and the decision (19 December 2026)

Anthony: "we need to make a decision at the end of this testing round". No more tests after these. They cost about $12 in all.

**Ask Hakken, 12 questions twice on each, marked blind against answers written first.**

| | Hydrogen (today) | Helium |
|---|---|---|
| Fully right, of 24 | 21, and 3 partly | 24 |
| Read better | 11 | 10, and 3 level |
| Right figure on the wrong dates | 3 | 3 |
| Claims too strong | 2 | 6 |
| Figures made up | 0 | 0 |
| Cost for one answer | 14.0 cents | 10.9 cents |
| Average time | 29 seconds | 22 seconds |

Helium passes. The answer key was wrong on question 3: 942 visits bought, making 947 purchases.

**The eye, Neon on Low as today, read blind.**

| | Neon on Low | Helium on Low | Helium on Medium |
|---|---|---|---|
| Cost for one press | 6.5 cents | 2.5 cents | 4.4 cents |
| Average time | 28 seconds | 16 seconds | 31 seconds |
| Pairs read better against Neon | | 6 of 20, Neon 13, 1 level | 8 of 30, Neon 17, 5 level |

Helium fell short of the half it needed, on either setting. Most of Neon's wins were slight. Medium costs more and doesn't help.

**Faults the tests found in our code, all fixed the same day.** Three were handed to the models wrong:

1. Ask Hakken was given a period's code and how far the data ran, never its dates, so November's figures were dated to 18 December. Every Google Analytics, Bing and Search Console read now gives its own dates (`convex/utils/assistantDates.ts`).
2. Pages a visit was handed over as a whole number, so 1.4 read "1", and its change was worked out after rounding: 27.3% for 36.2% (`moved`, `own/shared.ts`).
3. The whole of November's figures on Insights' page were reworded to "the same days of November" (`partMonthSaid`).
4. A channel and a device joined with no figure counting the two together, and "More visitors left" with no figure, are now left off (`sentenceSlip`). On 877 real sentences they catch 6: the three false ones and three that only lose a line with no figure.
5. Ask Hakken is told never to say why people did something as if it were known, and never to give a saved piece of advice's figure as a month's.

6. A screen's saved advice never held the dates its figures were for, so "fell 25%" was given as November's. Search Console's and Google Analytics' screens now save their dates with it, and Ask Hakken is told both together: "For 1 to 30 November 2026 only: …" (`adviceDated`). Advice saved before that day has its figures left out until its screen is opened again.

**Re-run on Helium on Low, only what failed: five presses and three questions, 41 cents.** Dates, 1.4 pages a visit and the joined lists all came back right. "More visitors left" came back once in two, worded another way, and the check was widened for it.

**Switched on dev the same day** (Anthony: "Switch Ask Hakken"). The chat job in Admin is on Helium. The eye stays on Neon and every other job on Hydrogen. Drafted review replies share the chat job, so they moved with it. Two fixes came first:

- A model named with no number in it now takes the newest family's settings (`vertexModelRules`).
- Ask Hakken's screens sent the platform's default model with every question, so a model set for the chat job alone was never used. `getActiveModels` now opens on the job's own default.

To go back, set the chat job to Hydrogen in Admin. It stays switched on.
