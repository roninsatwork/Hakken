---
product: Hakken
documentation_type: Plan
feature_area: which newer kinds of data a company buys
status: Built on dev, 25 November 2026
last_reviewed: '2026-11-25T21:00:00+00:00'
---
# The newer kinds of data follow the Features switches

**25 November 2026.** Anthony, on Period House Group's Schedules page: "i want to remove the settings from that page and
make the feature page the toggle - we need to rejig the software so turning on generative search does all this at the
company and global level". The mapping below was shown to him and he said "Yes, build it".

## Before

A box on each company's Schedules page, "New kinds of data", held a switch per kind (discovery-local-reputation-ai-plan.md,
D16; 2026-10-09, "hold until I say"). Every one started off, and on 25 November every one was off for every company.

## Now

Each kind follows the section that shows it, on a company's Features tab and in System Settings → Features for everyone
(`convex/collectionParts.ts`, `PART_FEATURE`). A section on buys its kinds on the company's runs; a section off buys none.
The Schedules page box, its words and its save are gone. The saved rows (`collectionParts`) stay in the database, unread.

| Kind | Follows | Read by |
|---|---|---|
| Local: Google profiles and Maps | Visibility | Local pages |
| Reviews | Visibility | Reviews pages |
| Brand radar | Visibility | Brand radar pages, the eye, Insights' AI search |
| Web mentions | Visibility | Mentions pages |
| AI apps as people see them | Generative Search | Businesses' cards and map, Your pages' reads, Google AI Mode's answers |
| Buyer questions | Insights | Insights' buyer panel, Full answers |
| ChatGPT mentions (United States websites) | Insights | Insights' AI search |
| AI demand | Nothing: retired 24 November 2026 (3fe17627) | — |

## What it means for money

Sections are on unless switched off, so every company with them on buys these kinds on its next run. AI apps cost less
than the models they replace (0.4 cents an answer on dev, against 1.6 to 3.7). The rest add to a run; Brand radar is the
largest, about $6 a month across dev's companies on its last block.
