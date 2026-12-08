---
product: Hakken
documentation_type: Plan
feature_area: Clients set up their own account on the user frontend
status: Agreed; every client screen drawn, nothing built
last_reviewed: '2026-12-05T12:00:00+00:00'
---
# Clients do their own setup, like a SaaS

**5 December 2026.** Anthony: "i want the users on the front end to work like a SaaS and not involve me for
everything". The day before: "i dont want them to be reliant on super admin to do all this". On 5 December he went
through an audit of every super admin screen for a company and decided, item by item, what moves to the client's own
screens. Fan-out queries and Tracked questions have their own plan,
[clients-make-their-own-changes-plan-2026-12-05.md](clients-make-their-own-changes-plan-2026-12-05.md). This plan is
everything else.

**Nothing here is built.** Every client screen is drawn, on one canvas (see "Drawn 5 December" below). Each client screen is drawn on a canvas and signed off before it is built
(`docs/developer/drawing-guide.md`), with today's page as the first board wherever one exists. Anthony picks the order.

## The rule for every client action

1. **The website is the caller's own**, checked with `requireMySite` (`convex/siteAccess.ts`). The super admin
   functions this plan reuses don't check the caller's company, because only a super admin reaches them today.
2. **Read-only and auditor accounts are refused**, as `requireAsker` does in `convex/generativeAsk.ts`, and they see
   none of the buttons.
3. **Anything that spends money charges the company credits or has a limit per company.** A limit is refused plainly
   on screen, never cut quietly.
4. **Nothing starts by itself** unless Anthony agrees that start in so many words.
5. **The super admin keeps every action he has today.** Clients get them as well.

## What moves to clients

### 1. Adding and taking off their own websites

Anthony: "super admin and also the clients" (asked with the example of Ronins buying newshop.co.uk).

- A client's admin adds one of their own websites. Today only `websites.addCompanyWebsite` (`websites.ts:645`) does
  it, super admin only.
- A client's admin takes one off after a yes or no (`removeCompanyWebsite`, `websites.ts:709`). For that company it
  deletes the website's tracked searches, questions, Classifications, profile and Search Console connection, with no
  undo. What was collected stays with the website.
- Admin's add form says when a website is already known, with weeks of history (`previewWebsiteHost`,
  `websites.ts:98`). History can only come from another company's account, so the client's add says nothing about it.
- Nothing limits how many websites a company has. Each is collected and charged every month once the company's
  collection is on. A limit per company is proposed, held for his call below.
- Where the button sits is to be drawn. A company's websites are listed in each section.
- **Auto Setup runs by itself when a client adds a website.** Anthony agreed "It runs by itself" (5 December), asked
  with the same example: Hakken fills newshop.co.uk's empty boxes as soon as Ronins adds it, and nobody presses
  anything. Those are its names, profile, countries (when none are set), tracked Google searches and tracked
  questions (`autoSetupRun.ts`). It adds no tracked websites: the client adds those (item 2). This is the one start
  in this plan nobody presses. Before it can run for a client:
  - It charges the company credits. Today it charges none (NEC's run cost 33 US cents, 19 October).
  - It has a daily limit for each company. Today's limit of $10 a day is shared by every company
    (`spentToday`, `seoCollectionLimits.ts`), so one company could use up everyone's day.
  - Its rankings buys follow the company's collection switch. Today they go to DataForSEO whether it is on or off.
  - It still fills only empty boxes and never switches collection on (`setupWorkOf`, `autoSetupStart.ts`).
- The super admin's Run Auto Setup button stays as it is.
- **Drawn 5 December, waiting for his word:** canvas
  [Clients do their own setup](https://claude.ai/artifact/7q9mApeqQ1NzSaHX2XyxH5) (first called Clients add and
  remove their own websites), boards and source in
  `docs/plans/assets/clients-add-websites/`. A new page, Your websites, under Organization in the client menu (only a
  company's admin sees Organization), with Add a website, a website being set up and Remove. Three things on it are his
  call:
  - **Where it sits.** Visibility already has a page called Websites, which lists the same websites. The buttons could
    go there instead, but Visibility can be switched off in Features.
  - **Removing a website stops its tracked websites.** Today they're left behind, still collected every month and
    shown under "On their own" on Visibility's Websites. The board stops them. That is new.
  - **Auto Setup for one new website.** Today a run fills what's empty across the whole company (`beginCompanyRun`),
    so one add would also fill the other websites' empty boxes. The build can narrow it to the new website.

### Drawn 5 December: every screen

Anthony asked the same day for every action here to be drawn with screen 1: "how dp thje classify a page / how do they
do evertythgn i sake for". All of it is on the one canvas,
[Clients do their own setup](https://claude.ai/artifact/7q9mApeqQ1NzSaHX2XyxH5), with its boards and source in
`docs/plans/assets/clients-add-websites/`. Every row is made up, for Ronins.

- **A website's own settings.** Clicking a website on Your websites opens its settings, with a menu down the side, as
  Admin has tabs for a website: Names and profile, Countries, Tracked searches, Tracked websites, Classifications,
  Classify pages (first called Pages) and Collection. Each page is the client's version of an Admin tab, calling the
  same function.
- **Three ways for a website's settings, then the mix, which he picked.** Asked "are these the best screen designs and UX we
  can make", I said no; he answered "redraw 3 ways please", "in an easy way i can review and understand". Each way
  does the same three jobs for ronins.co.uk (track a search, track a website, sort pages into Classifications); only
  where they sit changes. The pages the lists open (add a search, track a website, change a Classification, Classify pages)
  are the same in every way.
  - **Way 1, each list on the page that shows it.** Tracked searches becomes a new Visibility page under Organic
    search, and Classifications a new one under Site; Tracked websites is today's Visibility page with Track a
    website and row actions added. Fan-out queries and Tracked questions were built this way on 5 December
    (`6077ce27`). Names, countries and the collection day go on one Settings page for each website. The two new
    Visibility pages aren't drawn with a chart or the eye. Tracked searches would need both; whether Classifications,
    a list with no clicks or visits, gets the eye is open (Visibility's Websites and Citations pages have none). Visibility already has a Pages page, so the
    Classifications list's own Pages page was renamed Classify pages in every way.
  - **Way 2, one settings page for each website.** Settings → Your websites → ronins.co.uk holds What's tracked (a
    line for each list, which opens it), names, what the business does, countries and the collection.
  - **Way 3, a menu of settings pages for each website.** The first drawing; Tracked searches lost its three
    figures.
  - **The mix, recommended and drawn on its own page.** Asked "why is the best ux fot a self serve SaaS", I
    recommended a mix of Ways 1 and 2, with Way 3 the weakest. Tracked searches and Tracked websites sit in
    Visibility, as in Way 1, so a client changes them where they read their figures. Everything else about a website
    is on one Settings page, as in Way 2, and Classifications and Classify pages open from it: Visibility, Search
    Console, Google Analytics, Bing Webmaster and Microsoft Clarity all split their figures by Classification, so it
    belongs to the website, not to Visibility. Visibility's menu gets no Classifications page. He said "draw the mix
    on a diffetetn pge": it's the canvas's second page, The mix, ten boards, with the three ways left as they were
    on the first page. **Picked 5 December:** "ok this is ghood i liek the mix". That settles where each part sits;
    it isn't the go to build, which waits for his word.
- **Organization is called Settings.** Anthony, on the canvas (5 December): "I asked for this to be settinggs". The
  boards draw the client menu's section and the top bar as Settings. Every page in it already lives under
  `/app/settings`.
- **No Billing in the client menu.** Anthony, on the canvas (5 December): "i nver asked for a lcient billing page - we
  have a usage page". The client Billing page (`/app/settings/billing`) came with the Sonae framework on
  14 September (`09fe3545`), and the credits work changed its words on 2 December (`dc6a1f62`). The boards leave it
  out; the build takes the client's page out of the app, and Admin's Billing (`/admin/settings/billing`) stays.
  Besides the menu, two things lead to the client's page today, and the build points both somewhere else (not yet
  decided): the eye's out-of-credits note ("Add credits in Billing", `SeesPanel.tsx:99`) and the Billing link at
  the top of the Dashboard under Organization (`BillingLink.tsx`, `app/settings/page.tsx:123`). Stripe's checkout
  and billing portal also return to it (`billingState.ts:141`, `billingActions.ts:68`), but Stripe is off today
  (`hakken.billing.json`, `enabled: false`).
- **No Auth Diagnostics in the client menu either.** Anthony, on the canvas (5 December): "Auth diagnostics - wtf is
  this, who asekdc ro this". It came with the Sonae framework on 2 June (`c2c6726a`, "Harden invite-only login
  flow"). The boards leave it out of the client menu, and the build takes the client's page out too; Admin's own
  Auth Diagnostics (`/admin/auth-diagnostics`) stays.
- **Settings** gets two new pages, Your company and Your websites. Team Members is today's page, with Invite
  someone and Change someone as pages of their own (the pencil opens Change someone).
- **Different from the plan, for his word:** the four source switches sit together on Collection, beside the
  collection day, not on each source's Connection page (item 8). Connect on Collection opens Clarity's Connection page.
- **Admin's Pages and Classifications switch** becomes two pages in the menu, as switches aren't drawn.
- **Stop tracking asks first.** Admin's Remove for a tracked website doesn't today.
- **No suggested websites.** Admin's Websites you could track isn't on the client's page: Suggested competitors came
  off the client screens on 1 December (`organic-suggested-removal-2026-12-01.md`), and Anthony took the table off
  the board on 5 December ("we removed tnis shit fropm the entire fucling frontend").
- **Auto Classify** is the Classify pages page's button, using credits (item 7).

### 2. Tracked websites

- Add a tracked website to one of their own websites (`websiteAttachments.addTrackedCompetitor`, `:157`). It is
  refused plainly at the website's `competitorsPerSite` limit. Today an extra one is added and quietly never collected
  (`competitorsCut`, `seoCollection.ts`).
- Stop tracking one (`removeCompanyWebsite` on a tracked website).
- Move one to another of their own websites (`setTrackedPairing`, `:203`), never to none: a tracked website on no
  website of theirs has no limit. Once moved, it's checked on the searches and questions tracked for the new website
  (`listOwnerHold`, `utils/websitePairing.ts`), on its day and from its place. The board says so.
- Clients see tracked websites today on Competitor comparison and Competitor overview, read-only.
- **Stays with the super admin:** tracked websites on none of the company's websites, and names for a tracked
  website. Names are pooled across companies, so one company's names would change another's Brand radar figures.

### 3. Names and business profile for their own websites

- Up to five names (`holdProfiles.setHoldBrandNames`, `:252`) and the business profile (`setHoldBusinessProfile`,
  `:290`). Their own websites only. Saving buys nothing.

### 4. Market: adding a country

- A client adds a country beside the main one (`setSearchConsoleCountries`, `searchConsoleCountries.ts:190`), up to
  `consoleCountriesPerSite`. It costs Google quota only.
- **Stays with the super admin:** removing a country and changing the main one (both delete Search Console figures
  and fetch them again), and Where you watch from (it changes every paid check and moves the tracked websites with it).
- **Found 5 December:** a website with no countries yet uses the country of the place it's watched from
  (`mainConsoleCountry`). The first country added then becomes the main one, and if it's a different country every
  Search Console and Google Analytics figure is deleted (`prepareMainCountryOf`, `prepareAnalyticsCountry`). The client's
  add has to stop a first add doing that.

### 5. A website's collection day

- A client picks the day of the month, 1 to 28 (`setCompanyWebsiteSchedule`, `websites.ts:656`).
- **Fix first.** Moving the day later in a month already collected buys a second full collection that month: a
  monthly schedule is due when its latest day is after the last collection (`shouldRunWorkflowSchedule`, called from
  `seoScheduleService.ts:239`). A website is collected at most once a calendar month. The fault reaches the super
  admin's Schedules page today too.

### 6. Tracked Google searches

- A list of them, Add a search, pause and remove (`websiteCanonical.addWebsiteKeyword` `:495`,
  `setWebsiteKeywordActive` `:512`, `removeWebsiteKeyword` `:537`). The client's list went with Google results on
  30 November. `siteGoogle.listSearches` (`:110`) is a client read no screen calls today.
- Up to `trackedPerSite`. A search two companies track is still bought once.
- Clients can already add one from Keyword research's Track and from Fan-out's Track tick.
- Drawn like the Tracked questions boards of the Fan-out plan, so the two look alike.

### 7. Classifications

- Add, change and remove a Classification and its address rules, the suggested start, and setting a page by hand
  (`pageClassifications.ts`: `createPageClassification` `:611`, `updatePageClassification` `:653`,
  `removePageClassification` `:756`, `setPageClassification` `:785`, `removeClassificationFromPage` `:822`,
  `suggestPageClassifications` `:878`). No AI cost, one website only.
- Clients need to read the classification types, and `classificationTypeChoices` (`classificationTypes.ts:71`) is
  super admin only today.
- A change shows on every past period of every screen at once. One chart is the exception: by Classification on a
  conversion's own page in Google Analytics (`ConversionsByKindCard`, reading `landingKind`), each day keeps the
  Classification it had. The Conversions page's map follows a change like everything else. Removing a Classification deletes the
  pages set by hand under it, with no undo. The screens say both.
- **Auto Classify's button moves once it charges credits.** It charges none today, and any change to a Classification
  makes the next press ask about every page again ($0.86 for More Handles' 8,374 pages, October).
- **Stays with the super admin:** the classification types (one list for every company) and the limits.

### 8. Turning a source on or off for a website

Anthony: "Clients switch it too".

- For Search Console, Google Analytics, Bing and Clarity, where the section is on for the company in Features, the
  client gets On or Off for each website on that source's connection page, beside Connect
  (`websiteSources.setSourceOn`, `:205`). Features stays his.
- **Stays with the super admin:** the rankings and AI answers switch (`setRankingsOn`, `:241`).
- **Checked 5 December:** switching a source on or off books nothing (`setSourceOn`). Back on, Search Console and
  Google Analytics fill in from the newest day they hold, up to 90 days back (`recentWindow`, `analyticsWindow`).
  Bing Webmaster gives six months at once. Clarity keeps about three days, so it can only fill in those.

### 9. The company's description and About

- A client's admin edits both. `companies.updateCompanyProfile` (`:434`) is super admin only and edits the name too.
  The name stays his.
- **Found 5 December:** nothing reads either field today, not even Ask Hakken. Only Auto Setup fills them when they're
  empty (`autoSetupSteps.ts`). The board says nothing about who reads them.

### 10. Invites that send

- Send invite on Settings, then Team, makes the account and sends no email (`users.addUser`, `:283`). It sends the
  stored invite email (`invites.dispatchInviteEmail`, `:352`), never a subject or body the client writes. The
  template stays his.
- Team's edit form is a pop-up with fields, which breaks the pop-up rule, so it becomes a page of its own.
- Sending an invite again is new: today's page can only cancel one.

## Stays with the super admin

Anthony, 5 December: the widget ("no widgets on the user frontend"), company knowledge and Decisions. He agreed the
rest of the audit's list: Auto Setup's own button, the collection switch, limits, runs, plans and credit packs, Features,
AI models, the company prompt and AI rules, evals and chat logs, creating companies, the classification types,
Where you watch from, removing a country or changing the main one, and Admin's list of every website.

## Held for Anthony's call: what still needs him

Under "work like a SaaS", these still need the super admin. Each waits for his word.

Settled: **setting up a new website** runs by itself when a client adds one (item 1).

1. **The company's collection switch.** On 30 November it was left on only for Ronins Agency, so a client's new
   website is collected only once he switches it on.
2. **Credit packs.** Clients ask for one and he adds it and invoices by hand (2 December).
3. **A limit on websites per company.** None exists.
4. **Signing up.** Only he creates a company.
5. **Auto Setup when he adds a website.** Agreed only for a website a client adds. When he adds one, he still presses
   Run Auto Setup.

## Screens to draw

All drawn on 5 December, on the one canvas above.

1. Adding and taking off websites (new), with what the client sees while Auto Setup fills a new one
2. Tracked websites (Competitor comparison and Competitor overview are today's pages)
3. Tracked Google searches (new, like Tracked questions)
4. A website's settings (new): names, business profile, adding a country and the collection day
5. Classifications (new): the list, an Add and Change page, the pages with their Classification, the suggested start
6. The Search Console, Google Analytics, Bing and Clarity connection pages (today's pages): On or Off
7. Settings (today's page): description and About
8. Settings, then Team (today's page): invites that send, and editing as a page

**Needs no drawing:** the collection day fix, the two checks in the rule above, invites really sending, credits for
Auto Classify, and Auto Setup's credits, limit for each company and respect for the collection switch.

## Decisions this replaces

These are dated records and stay as written:

- `websites-and-competitors-plan.md` (21 September): "Super admin only for now, shaped for self-serve later."
- `user-sites-plan.md` D1 and D6 (23 September): editing a site's searches, questions and tracked websites "Admin
  only, for now", and "Adding one stays in admin."
- `page-groups-plan.md` decision 1 (3 October): Classifications "Admin only for now".
- `search-console-plan.md` §16.1 (3 October): "Countries are set only in admin", for adding a country only.

## Faults the audit found

- **Fixed:** a read-only account attached to a company could write its AI rules (commit `5194b7fc`).
- **Open:** the second collection in a month (item 5).
- **Open, found drawing screen 1:** removing a website leaves its Clarity connection on, and Clarity's collector keeps
  collecting it (`agentCollections`, `clarityAgentRun.ts`). `forgetHold` clears Search Console, Google Analytics and
  Bing Webmaster only. It happens when the super admin removes one today.
- **Open, in the Fan-out plan:** Fan-out's Track lets read-only accounts add tracked searches (`trackSiteFanOutQuery`).
