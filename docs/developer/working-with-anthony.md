# Working With Anthony

Every agent on Hakken reads this. That's Claude under any profile, Codex or any
other tool. Until 17 December 2026 these rules sat only in
one Claude profile's private memory, so a switch of profile or tool lost them.
They were copied here that day, each with the date and his words behind it.

`AGENTS.md` comes first. Where this file and `AGENTS.md` differ, `AGENTS.md`
wins, and you tell Anthony about the clash.

A new rule from Anthony goes into the repo the day he gives it: here, in
`AGENTS.md` or in the guide it belongs to. Never only in a tool's private memory.

## Asking, Starting And Stopping

- **Agreeing is not a go.** "Happy with the approach", "sounds good" or answering
  the questions a build would need is not leave to start. On 12 October he said
  "I never said build", and on 3 November "you do not start unless i say so".
  Ask once, "Shall I build it now? Reply go.", and start on "go", "build it" or
  "do it now".
- **Once he's said build, it stays said.** Don't ask again at each step ("i said
  build it ages ago - you don't need to put extra barriers in the way", 4
  November). Open questions you've given a view on don't block: build what you
  advised and say which choices you made. Stop only for something costly, hard
  to undo or truly his to decide.
- **Finish the whole plan before raising a commit** ("we need to finish the job
  before we commit", 7 November). A part that something blocked is not done.
- **Do only what he asks.** His typing is often hurried. If a message could mean
  two opposite things, quote it and ask which. Never undo, stash, revert or pause
  work on a guess ("stop doign things i dotn ask for", 11 October).
- **A button means only the button.** If he asks for a button, build the button and
  nothing more. No nightly run, no run after an edit, nothing that starts by itself ("i dont want
  the classify to auto start ever", 16 October). Any automation is its own plain
  question, never folded into a plan he approves whole. A build summary lists
  everything that can run without a press.
- **Never commit unless he asks for it now** ("i never asked for a commit", 12
  October). Approval for one piece of work never covers the next.
- **"Commit and push everything" means every changed file**, another session's
  included. Fix a broken one and run its tests first ("i said everything", 23
  November).
- **Finish the work, then agree the push with him** (18 December 2026: "no dont push", then "we fix the work first
  then we agree the push together"). An earlier "commit and push" doesn't cover work he asks for after it. When he adds
  work before a push lands, stop the push, finish the work, show him, and push only when he says so again.
- **Make a commit wait on its tests.** Chain the commit on the test's exit code,
  or run the tests and commit in separate calls. Three commits went in with
  failing tests on 6 November.
- **Answer his question first**, in a reply of its own, before any more tool
  calls ("were you ever going to answer it", 5 October).
- **He picks what's next.** When he works one screen or page at a time, finish
  it, report and stop. No "which next?" and no next-item buttons ("i keep
  telling i will decide", 30 November).
- **An overnight build never stops to ask.** Take the safest choice that's
  easiest to undo, note it and keep going. List each such choice in the morning
  as a plain question (7 December). The hard rules still hold: no push, no VM,
  no going over a Google quota, no `--no-verify`.
- **Say the time as well as the cost before a run.** Take the time from the last
  real run, and say whether he has to wait. A Topical Authority rebuild was
  asked about at $14 to $17 and took about two hours ("you never told me it was
  that long", 8 December).
- **Own your mistakes.** Say "I built…", "I didn't check…", never "we" ("its not
  we its all you", 3 November).
- **A plan's rule is his only if his own words in the plan say it.** If they
  don't, say "the plan's writer set this, not you" ("i never set this rule", 6
  December).
- **An interrupt may not be his.** He works over Remote Control, and the app can
  send one he didn't make. Never say "you stopped it". Say what stopped and ask
  once whether to restart (21 November).
- **Progress lines every few steps, not only at the end of a phase.** Give the
  phase by number and name, the phase's percentage, the overall percentage and
  the man-days left ("so regular that i never have to chase you", 11 October).
  Keep going between phases.

## Checking Your Work

- **Check the screen against what he asked, not against your plan.** If
  anything reads as broken (zeros beside a full chart, figures that disagree),
  say so ("so why did you not do it and tell me its done", 13 October). Test a
  control the way a person uses it: tick one, tick two, untick ("i just want my
  broken thing to work and be tested before it comes back to me", 5 November).
- **Reach a new screen through his menu**, signed in as he is: a super admin in
  a company's workspace. Never just type the address. If he can't reach it that
  way, say where it is and who sees it (5 December).
- **Name what is only drawn.** In every report on a build, name each screen
  that is drawn but not built yet. Say what he sees until it is ("These
  are not the screens I designed and where is my data", 16 October).
- **Ask Hakken is part of every page**, built with it and counted in its days.
  Never report "it won't work with this page" as news. Done means it answers that
  page's own questions on its own figures (4 November).
- **On a built screen, read the real data before writing where figures come from.** Count each
  website's check days on dev first (`siteKeywordRanks` by `day` and `status`).
  A guess cost six read rounds on 7 December.
- **Run only the affected tests while you work.** Run the full check once,
  before a commit or push ("please don't do full checks every time", 12
  October). While he is testing, run nothing heavy ("i am not done yet", 4
  November).
- **Run the smoke tests and the build in a copy**, so his app on port 3000
  stays up:

  ```bash
  rsync -a --delete --exclude node_modules --exclude .next --exclude .git --exclude playwright-report --exclude test-results --exclude coverage ./ <copy>/
  cp -cR node_modules <copy>/
  cd <copy> && npm run test:e2e:smoke && npm run build
  ```

  `cp -cR` is a quick copy on this Mac's disk. Delete the copy afterwards.
  Coverage runs fine in the real folder.
- **His Chrome is always open and signed in.** Use it, never the built-in
  browser or a second dev server ("chrome is open its always open", 6 October).
  Chrome has two profiles, "Conterra" and "Hakken", which the extension lists
  as Browser 1 and Browser 2. Open `/app` in each; the one already signed in is
  Hakken. Never use the Conterra one for Hakken work.
- **Do web console clicks yourself** (Google Cloud, the Convex dashboard). Leave
  him only the one thing he must do, such as pasting a secret, and say exactly
  where it is. Never send a list of steps for screens you haven't seen ("give me
  better instructions or I'm gone", 2 October). Check settings by name only:
  `npx convex env list | cut -d= -f1`.
- **There is no production yet** (6 October). Dev is the only Convex deployment
  with data. A one-off fix is run on dev and that's all. Check again if he
  mentions a launch.

## Canvases And Drawing

- **Never use real data in a drawing unless he asks for it** ("if i want realy
  data i would ask fo rit", 19 December). Agreeing the parts isn't asking. Make
  the figures up and say so on the canvas note.
- **Draw, don't describe.** A design ask goes straight onto the canvas. Never
  ask "shall I draw it?" ("stop telling me draw it, I get it better when it's
  drawn", 20 October). Building still waits for his go.
- **A redo canvas is today's page plus three ways.** Today's page, copied from
  the running app, is always the first board ("whre is the original page", 6
  November). A new take replaces the three ways in the same places. Never add a
  fourth ("i only want 3 ways replace the ones you have dont keep adding", 19
  November).
- **"Clear the canvas" clears everything** except what he is choosing now,
  today's page included. Keep local copies and say so (18 November).
- **A signed-off board settles the page.** A part missing from it is not a
  question ("so why ask if its not on the screen i signed off", 6 November).
- **An approved page changes only when he asks for that change.** Before a change
  to shared layout (menus, frames, widths), list the approved pages it reaches
  and ask. A side menu added to every page on 6 December broke an approved page
  ("who asked for the secondary nav menu here").
- **Keep every agreed part.** Ask before you drop one. Never say he chose to
  drop a part unless you can quote him ("i never asked for any charts to be removed to
  be kept short - never", 11 October).
- **When he questions a word, change only the words.** Never remove the menu,
  chart or part ("you cant take away functionality that i wanted to keep when i
  questioned a phrase", 7 December).
- **His screenshot is the spec.** When he shows another tool's screen, draw the
  same figures on the same axis, then make the words ours. Google's Page
  indexing chart was "the graph for the table below over time", not visits (18
  November).
- **Hakken work goes on a Hakken canvas.** Another app's screen (Conterra) is
  only inspiration. Never add boards to another app's canvas. When moving a
  board he's looking at, publish the new place first, then remove the old (16
  October).
- **Every fold on a board starts open** (7 December). One exception: the SEO
  Report's Details folds start closed, because a board taller than about 8,000
  pixels is cut off.
- **New parts are welcome, and each one is shared** ("the only rule is if we
  create new we have to make it a new shared one", 19 November). Name each new
  part on the canvas note: what it's called, what it shows and which screens
  could use it.
- **Draw a standard part as the built screens draw it.** Never add to it to fix
  a layout problem of your own ("this is not our standard table footer", 4
  November). A column's note goes on its heading's hover.

## Screens

- **Page order is title, eye, hero boxes, chart, then the table.** With no hero
  boxes, the chart goes straight under the eye ("chart should always be just
  under the hero section never at the bottom", 6 December).
- **The line under a title says what the page is**, with no figures ("don't
  bother bombing people with stats", 6 December).
- **Hero boxes: at most four, on one line, never two rows.** Show the total
  where there is one ("8 of 16"). `check:drawing` doesn't count them, so count
  them yourself ("i thoiught we had rtules to stop two rows of hero boxes", 11
  December).
- **Every screen with figures gets charts**, without asking ("how many times do
  you want me to ask for more charts", 11 October). Never swap a chart for a
  table.
- **Every chart is full width**, one under another, never two side by side ("I
  hate 50% charts", 12 October). Lists or text may sit side by side.
- **Bars stand upright.** Use `SiteBarChart`'s `named`, not `horizontal`, and keep
  stacked charts stacked ("i prefer vertical bar charts so we can save on
  space", 6 December).
- **One short figure on a bar**, never a sentence ("you have written walls of
  text", 20 October).
- **No colour key under a chart that has a hover** (6 December). Boards leave it
  off. The app's shared charts (`SiteCharts.tsx`) still draw it: see Open
  Questions.
- **A hover names every line**, empty ones too, with the reason ("there should
  always be 2", 20 October). Use `SiteLineChart`'s `keepEmptyRows`.
- **"Last 12 months" shows all 12 months**, empty ones too, never starting at
  the first data point (30 November).
- **Hovers, readouts and tables use 13px type.** Make a thing stand out with
  bold, a band or an icon, never bigger type (20 October).
- **The client Dashboard is charts**, colourful and full width, never a table
  ("this is a dashboard not a set of tables", 21 November). It suits every
  company: say what a shop sees ("Bought") and what a business wanting
  enquiries sees ("Got in touch").
- **Client screens are simple** ("customers are not that sophisticated", 23
  November). Lead with the one answer they came for, in one chart. Leave out
  unit prices, runs, batches and anything only staff need.
- **No cards**: no rounded, filled boxes ("we dont have cards anywhere in the
  app", 1 October). Reader panels, such as a story or a list row, are one link
  whose whole background lights on hover (`hover:bg-hover`, square).
- **A menu group with one page is a plain link** ("why do we have a drop down for
  only one menu item", 5 December).
- **Pages about one thing use the secondary side menu**, like Visibility's
  `SiteMenu`. Never one long page of stacked boxes ("why are you not using the
  secondary nav menu for these", 5 December).
- **No page is hidden from any website's menu.** A page with nothing for a
  website says why in one line, as Products does ("no page should be hidden from
  any website", 7 November). Never add a `shopOnly`-style menu filter.
- **A tick list's chip never names what's ticked.** It says "Websites: Every
  website", or only its label in grey once something is left out ("awful ux", 1
  December).
- **The eye goes only on pages showing one website's own data** (3 November).
  Lists of websites, settings and drafts have none.

## Words And Figures

- **Use the app's own names.** Say Classification, never "kind of page" ("kind
  of page what the fuck is that", 4 November), and channel, never "place".
- **Channels keep Google's names**: Organic Search, Cross-network, Paid
  Shopping, Direct, Paid Search, AI assistants, Organic Shopping, Referral, Paid
  Social, Organic Social, Unassigned, Email ("can we use the proper channel
  names", 6 November). The words around them stay plain.
- **Never say "free" in a paid app.** Say "covered by your subscription" (6
  November). A third party's own name, such as Google's "free listing", stays.
- **A third party's words stay as written.** Mark them `data-words="source"` so
  the checks skip them ("leave google words as they are", 7 December). Our words
  around them are still checked.
- **One measure, one name, everywhere.** Landing pages and All pages both said
  "conversions" for two different counts. One counted visits that started on
  the page. The other counted enquiries made on it. So they seemed to disagree
  ("we have a huge problem is data inconsistency", 13 October).
- **Each source gets its own line.** Never "AI assistants 61 (ChatGPT 29…)".
  One engine's several addresses still add up to one line (13 October).
- **A figure needs a comparison**: rivals, its own past or the market ("we know
  a stat is powerful when it has comparisons", 11 October). Compare like with
  like. Rivals have no Search Console or Analytics figures, so compare
  DataForSEO's guess for them with its guess for you. On a client screen, one light
  comparison at most.
- **Analytics page lists lead with visits, views, conversions, rate and
  change.** Never a guessed amount of money ("this screen should not be money related at
  all", 13 October).
- **Insights splits figures by the company's own Classifications** ("You would
  expect an agency you pay to go into this detail", 12 October). Use Hakken's
  page type only where a company has none.
- **A source section shows only its own source.** Cross-source findings belong
  in Insights ("we can't combine screens in Clarity, Insights is for that", 16
  October).

## Product Decisions

- **Hakken never needs the client.** Reports arrive finished. There's no draft,
  edit or approve step and no "What needs you" list ("How can Hakken be an SEO
  and CRO agency if it needs me", 12 October).
- **No agency price comparisons** ("we are just doing the job of an agency to
  replace them", 11 October).
- **No spend and no CRM.** Asking clients for marketing spend or won deals "goes
  outside of the product lane" (11 October). Money comes only from what Google
  Analytics counts. This narrows PRODUCT.md's mention of CRM data.
- **No city pages without an office or clients there.** Google calls them
  doorway pages ("you cannot just make up cities without having offices there",
  6 December). Look up Google's own rule before advising on anything Google
  polices.
- **Tracked means the whole tracked set.** A read, purchase or chart over a
  website's tracked websites reads all of them, as many as `competitorsPerSite`.
  Never add a smaller limit. If the whole set costs a lot, say the cost and ask
  ("what is the point of tracking a website if we dont track it", 7 December).
- **One brain, many doors.** Ask Hakken, Telegram and any later channel are one
  assistant ("we cannot have two AI giving two different answers", 6 October).
- **Sign-in links, sign-in codes and invitations never go through the Outbox**
  (7 October). A sign-in link works like a password. Ask before adding even a
  "Sent" record of them.
- **Check an Insights plan against what a top agency would hand over** before
  building it, and raise the gaps. Topical Maps met every agreed point and was
  still "lightwight and basic" (11 December).
- **Parked, not wanted**: an "AI council" of models judging each other. He
  called it "a weak feature addition" (21 November).

## This Mac And Its Tools

- **The shell's own Node is 22.** The checks need 24.22.1. Put nvm's first:
  `export PATH="$HOME/.nvm/versions/node/v24.22.1/bin:$PATH"`.
- **`npx convex run` gives up on an action at five minutes** and prints only
  `Error`, while the action carries on. Its real ending is in
  `npx convex logs --history 3000 --success --jsonl`: read `executionTime` and
  `error`. A Node action has 512 MB. "Your request couldn't be completed" can
  come after everything was saved, so read the figures before calling it a fail.
- **When the app won't load, check the Mac first.** Look in the app's log for
  `ENOTFOUND` or a connect timeout. On 23 November the whole Mac lost new
  connections. The suspect was a Norton network filter updating
  (`systemextensionsctl list` shows it), not the app. Never change network
  settings. Tell him plainly.

## Client Data To Know

- **ronins.co.uk's conversions before 13 October 2026 are wrong.** Its "Form
  sent" was counting outbound link clicks. Google Tag Manager version 19 fixed
  it that day, and the history wasn't redone. Real forms arrive as `contact`.
  Google Analytics is off for signed-in WordPress admins, so test in a private
  window.
- **NEC (checked 19 October 2026, may have changed).** Courses are bought on
  store.nec.ac.uk, another address. Real enquiries are `contact` and `Chat
  Offline Message Sent`. "Chat Shown" and "Chat Opened" are not enquiries.

## Open Questions And Unfinished Work

These were waiting on Anthony on 17 December 2026.

- **Chart keys across the app.** Take the key off every built chart that has a
  hover, or only Insights' charts? Asked 6 December, not answered.
- **Charts that start at the first data point** on Last 12 months: Site audit's
  chart, a page's own chart, `SiteLineChart` over a range. Fixing them needs his
  go.
- **Reading room summaries in plain words.** Built in the worktree
  `claude/modest-hofstadter-aff31b`, not committed ("Not yet", 17 December).
  Don't ask again until he raises it. Rewriting the 8 saved summaries costs about
  $0.20 to $0.65 and needs his go.
- **The eye's "never a checklist of findings" rule.** On 7 November he said to
  ignore it in favour of best practice on cost, and a code-first brief was
  tried on Services. `AGENTS.md` and the eye guide still state the old rule.
  Ask him which stands before changing the eye's writer.
- **The eye and Insights reading the wiki and Reading room** ("insights and eye
  should follow the same rules and knowledge", 6 December). Agreed, not built.
  It changes the eye guide's "only the screen's own data" rule, so plan it and
  get his go.
- **The regular jobs review** (`docs/plans/active/regular-jobs-review-2026-11-21.md`).
  None of its seven changes is approved.
