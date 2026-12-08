---
product: Hakken
documentation_type: Plan
feature_area: Clients change a website's settings themselves (the mix)
status: Building
last_reviewed: '2026-12-05T21:30:00+00:00'
---
# Building the mix: clients change their own websites' settings

**5 December 2026.** Anthony picked the mix on the canvas
[Clients do their own setup](https://claude.ai/artifact/7q9mApeqQ1NzSaHX2XyxH5), page The mix ("ok this is ghood i
liek the mix"), then said "Go" to "Shall I build the mix now?". The parent plan is
[clients-do-their-own-setup-plan-2026-12-05.md](clients-do-their-own-setup-plan-2026-12-05.md); its items 2 to 8 are
what this builds. The boards are in `docs/plans/assets/clients-add-websites/` (`Mix*.dc.html`, `look/mix*-1440.png`).

## What the mix is

- **Settings → Your websites → a website** opens one page: its names, what the business does, its countries, Its
  pages (Classifications and Classify pages, each a page of its own) and Collection (the day and each source's On or
  Off). A line at the top says the two tracked lists are in Visibility.
- **Visibility → a website → Tracked searches** is a new page under Organic search, with Add a search, pause and stop.
- **Visibility → a website → Tracked websites** is today's page with Track a website, and a stop and a move button on
  each tracked website's row.

## In this build, and not

In:

- Settings is the client menu section's name (Organization today), with a new item, Your websites.
- Your websites lists the company's own websites; a click opens the website's page.
- Every action on the mix's ten boards, for a company's members, as the parent plan's rule says (below).
- The collection day fix (parent plan item 5), as clients get the day.
- Auto Classify charging credits, as the board says a press uses credits.

Not in, each waiting for its own word:

- ~~Adding and removing websites (parent item 1).~~ Joined this build on 5 December, below.
- Your company (item 9), invites that send (item 10), and taking Billing and Auth Diagnostics out of the client menu.

## The rule for every client action

1. The website is the company's own: `requireMySite`, and only owned websites change (a tracked website only through
   its own buttons on Tracked websites).
2. Read-only and auditor accounts are refused, and see no buttons (`requireAsker`, `AccessLevelProvider policy="app"`).
   Everyone in the company reads Settings, and only its admin changes it (`adminMutation`).
3. A limit is refused plainly on screen, never cut quietly. Anything that spends money charges credits.
4. The super admin keeps every action he has. Admin's functions are split into a core both sides call.

## Decisions taken in building

- **Moving a tracked website keeps its collection switch.** Admin's move switches a switched-off competitor back on
  (`setTrackedPairing`); the client's leaves it as it was, and refuses a move past the other website's limit.
- **A first country keeps the main one.** A website with no countries uses its place's country. A client's first add
  saves that one first, then the new one, so the main country never changes and no figure is deleted.
- **Tracked websites are refused at the limit when added**, counted per website (`competitorsPerSite`).
- **A website is collected at most once a calendar month** (`isWebsiteDue`), for clients and the super admin alike.
- **Auto Classify's price follows the rule the other prices use**: real cost with an 80% margin, a credit covering
  5 cents. More Handles' 8,374 pages cost $0.86 in October, about a credit per 100 pages asked about. A placeholder in
  `creditKinds.ts`, changed in Admin → Settings → Credit prices.
- **Tracked searches gets the eye**, as every Visibility page does (`src/hakken-sees-drift.test.ts`) and as Tracked
  questions has. The board drew the header and the table only.
- **Only a press in Settings charges for Auto Classify** (`startMyAutoClassify`). Admin's button charges nothing, as before.
- **One board line changed to be true.** The Classifications notice lost its two sentences about one chart keeping
  each day's Classification: no figures store a Classification, so no chart can. The country hint was changed too, to
  "with Search Console's next collection", and put back: Search Console's and Google Analytics' nightly runs both
  collect a website's other countries (`searchConsoleSync.ts`, `googleAnalyticsCollect.ts`), so the board's "overnight,
  in Search Console and Google Analytics" was true.
- **Everyone sees Settings → Your websites** (Anthony, 5 December 2026: "i want all users to be able to see this").
  At first Settings was the company admin's alone, and a super admin in a company's workspace found no Settings in
  the menu. Now every account in the company, and a super admin in its workspace, has Settings → Your websites in the
  menu and reads every page under it (`tenantQuery`, the company's own websites only). Only the company's admin sees
  save buttons and Auto Classify, and the backend refuses anyone else's change. Settings' other pages (its Dashboard,
  Team members, Auth Diagnostics) stay the company admin's.
- **One form frame for Visibility and Generative Search.** Generative Search's form frame moved to
  `app/_components/TrackingForm.tsx`, and Add a search, Track a website and the move page use it too.
- **A search that ranked before and isn't in the top 100 now says "Dropped out".** A search Google has never placed
  says "Not ranking yet". ronins.co.uk's "ai agency london" was once at place 1.
- **"Checked on Google from the United Kingdom".** The place list marks a place that takes "the" (`seoLocations.ts`),
  and `trackedSearchRoom` says so beside the place's name. The fresh reader found "from United Kingdom".
- **Your websites counts paused searches and questions too**, as Tracked searches and Tracked questions count them, so a
  website shows one number in both places.
- **A website that isn't the company's own says so** on its Settings page, in place of the page failing
  (`mySiteSettings` answers null).
- **Auto Classify's Usage line says what is charged**: each page it set out to sort when it was pressed. A run that
  stops early isn't given back, so "pages checked" wasn't true. Its refusal for too few credits ends "Ask for a pack to
  get more", as Usage says, not "Ask us for more credits".
- **`readWebsiteHost` moved to `convex/utils/websiteIdentity.ts`.** It's pure, and Track a website reads it in the
  browser to say the host an address is tracked as.
- **The move button shows only with two or more websites of your own.** With one, there's nowhere to move a tracked
  website, and its page says so if it's opened.
- **Tracked websites' table has six columns**: the website, its four figures, and the move and stop buttons. Today's
  chart and its Show switch stay, as the plan keeps today's page; the board drew only the table.
- **Track a website's example address is `https://www.example.co.uk/`**, a name no business owns.
- **Tracked searches' eye has no Ask Hakken read in ChatGPT or Claude yet.** The eye and Ask Hakken on the page both
  read the page's own figures.
- **The eye doesn't say the top three twice.** With every first-page search in the top three, the top-three finding
  counted the same searches again. ronins.co.uk's first press wrote "That search for ai agency gives you 1 search in
  Google's top three". The first-page finding now names its searches when there are three or fewer, and the top three
  is said only when it's fewer.
- **Shared parts' words are checked by a test, not `check:messages`.** The Classification editor reads its section at
  run time (Admin's words or Settings'), which the checker now skips as it skips a key built at run time.
  `src/app/(dashboard)/_features/sharedWords.test.ts` holds both screens' words to the keys each shared part asks for.
  `src/i18n.test.ts` skips such a file too: it checked their keys against "common", the one section it could read.
- **The fresh readers' changes after the boards.** "What it does" is "What it sells". Auto Classify's Usage line says
  it's charged when "someone on your team" presses it, that it skips pages a rule or a person has already sorted (a page
  taken out of a rule too), and pages it looked at before until a Classification is added or removed, or one's name, type or description changes (not its rules), so a second press doesn't
  look charged twice. "You can track up to 1,000 searches" names what's counted. With
  no search on page one the box says "None of the 4 searches checked is on page one of Google".
- **A tracked website's Tracked searches says whose list it is.** The table shows there too, with nothing to add, so it
  names the website it's compared with ("These are the searches you track for ronins.co.uk", `trackedSearchRoom`'s
  `listHost`) and says no limit: the tracked website's own limit isn't the one that counts. Its description says
  "where handlestore.co.uk ranks", not "where you rank".
- **Auto Classify's credits have no item in Usage → By work.** By work lists the menu's sections, and Settings isn't
  one (`sectionOfWork` answers null), so the month's total, Statement and By website count a press but By work's items
  add up to less. Waiting for Anthony's word: a Settings item in By work, or left as it is.
- **Usage's `about` lines aren't on any screen.** Auto Classify's was written beside the 14 already there, which no
  Usage screen reads (they read `sectionAbout`). Found by the fresh reader; left as it was.
- **A search's row opens the search's page**, as every Organic search table does, not only its name.
- **A website's settings have a side menu** (Anthony, 5 December: "why are you not using the secondary nav menu for
  these … its the worst ux", then "we need a secondary nav and now"). Settings → Your websites → a website is laid out
  as Visibility's pages are: the website's header with Choose a website, then `SectionMenu` beside the page. This website:
  Names and business, Countries, Collection. Its pages: Classifications, Classify pages. What's tracked: Tracked
  searches, Tracked websites, Tracked questions. Way 3's layout, which I had called the weakest.
- **Every page of the menu stays inside Settings** (Anthony: "we need to stay inside the section and not move outside
  of it", "all pages need to be inside it", then "copy them, don't move them … ensure people can also have it where
  you put it"). The three tracked pages and their add, track, move and change pages are Visibility's and Generative
  Search's own files, kept there, and opened again under `/app/settings/websites/<site>/tracked-…`
  (`(tracked)/layout.tsx`, `trackingPaths.ts`). In Settings every link stays in Settings, no row opens a page in
  another section, and no eye is drawn. A source's Connect link on Collection still opens that source's own Connection
  page, which Google's sign-in returns to.
- **Everyone in the company sees Settings → Your websites** (Anthony: "i want all users to be able to see this"),
  a super admin in a company's workspace too. Its saves are the company admin's; the tracked pages keep Visibility's
  rule, where anyone but a read-only account changes them.
- **A row's icon buttons show the app's own hover tip** (Anthony: "there are also no hover states for important
  functionality"). `RowIconButton` wraps its button in the kit's `Tooltip`, ending at the button's right edge so it
  stays inside the table; the names card's three icons have it too.
- **Adding and deleting websites joins this build** (Anthony, 5 December: "how can I add more than one website, this
  was the brief too"). I had left it out as "waiting for his word" and never asked the two choices it needed. Both
  answered the same day:
  - Deleting a website deletes the websites tracked against it ("delete them").
  - Adding a website sets up only that website ("adding a website only fills that website"): Auto Setup fills the new
    website's empty boxes and touches no other.
- **Removing a website is this company's alone** (Anthony: "deleting is only against this company, it needs to stay if
  the site is tracked by someone else"). `removeMyWebsite` deletes this company's hold of it with its names, what the
  business does, Classifications, offices, local competitors, tracked keywords and AI searches, and its Search Console,
  Google Analytics, Bing Webmaster and Microsoft Clarity connections and figures. It deletes the holds of the websites
  tracked against it the same way. The website itself, and what was collected for it, stay for any other company.
- **Microsoft Clarity's figures go with a removal now.** Search Console's, Google Analytics' and Bing's went; Clarity's
  connection, figures and recordings were left behind, by Admin's removal too. `clarity.purgeHold` deletes them in
  steps.
- **A website added in Settings is set up on its own** (`autoSetupRuns.websitesOnly`). Auto Setup names no company
  events for it, and buys its competitors' rankings only when the company's monthly collection is on.
- **Adding a second website pairs the tracked websites first.** A tracked website not yet compared with one of the
  company's own is paired with the first website before the second is added, so none is left without one.
- **Adding a website charges credits, with two placeholders.** 20 credits a website (`autoSetup` in `creditKinds.ts`,
  changed in Admin → Settings → Credit prices). A company's adds are refused for the day once its Auto Setup runs have
  cost a fifth of the Auto Setup agent's daily limit: $2 of $10, about six websites. No limit on how many websites a
  company has. All three wait for Anthony's word. Like Auto Classify, "Websites set up" has no item in Usage → By work.
- **A website isn't added while Auto Setup is switched off.** It would have been added empty and charged nothing, when
  the Add page says its names and lists are filled in. It's refused plainly instead ("Websites can't be set up at the
  moment"), as at the day's limit. Found by the fresh reader.
- **The fresh reader's fixes on Add and Remove.** The Remove pop-up says the tracked websites go before "You can't undo
  this", so the warning comes last. Add says "tracked keywords and tracked AI searches" and "what the business does",
  as the Setting up notice does, and "your company's admins", as a company can have more than one.
- **Settings is one menu item for anyone with only Your websites** (Anthony: "why do we have a drop down for only one
  menu item"). The company admin, with Settings' other pages, keeps the drop-down.
- **Your websites' table has no count beside its title** (Anthony: "we can see on the table there is only 1 website,
  remove it from the table header"). `TableBar` takes `counted={false}`.
- **Tracked keywords and Tracked AI searches** (Anthony: "this is tracked keywords not searches", "this is tracked AI
  searches not tracked questions"). The pages, their menu items in Visibility, Generative Search and Settings, their
  forms and refusals, and Usage's line were renamed, in English and Italian. Two names now meet others: Search Console
  has a Tracked keywords list of its own (its keywords from Google's own figures), and Admin calls fan-out queries
  "AI searches". Told to Anthony.
- **Settings' copies of the tracked pages close with their section.** Tracked keywords and Tracked websites close when
  Visibility is switched off for the company, and Tracked AI searches when Generative Search is
  (`TrackedSectionGate`); Settings' side menu leaves out what's closed. `src/section-gate-drift.test.ts` holds it.
- **A website's collection day can't buy more than one collection a month.** Changing the day moves the next
  collection, never adds one: a website collected this calendar month (UK time) waits for next month
  (`collectedThisMonth`, `isWebsiteDue`). Removing a website and adding it again doesn't reset it, as the collection
  lines stay.
- **Collection says what the day fills** (Anthony: "why does this not say it's all about the Visibility section and the
  others are collected daily"). The day is DataForSEO's monthly run, which buys Visibility's figures and Generative
  Search's, each while its section is on for the company (`collectionParts.ts`). The page names those sections in place
  of "Rankings and AI answers", and says the sources listed under it (Search Console, Google Analytics, Bing Webmaster,
  Microsoft Clarity) come in every day once connected, on their own collectors. A company with both sections off is
  promised no date, as the monthly run leaves it out (`listCollectingCompanies`).

## Phases

1. Backend: client functions over admin's cores, the collection day fix, Auto Classify credits, with tests.
2. Settings: the menu, Your websites, a website's page.
3. Classifications, a Classification's page and Classify pages, in Settings.
4. Visibility: Tracked searches and Add a search; Tracked websites' buttons, Track a website and the move page.
5. Words in English and Italian, a fresh read, look tests, the guards, the gate, and every screen looked at in Chrome.
