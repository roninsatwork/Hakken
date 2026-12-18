---
product: Hakken
documentation_type: developer guide
feature_area: Google Analytics
audience: developers and platform operators
source_repository: roninsatwork/Hakken
source_path: docs/developer/google-analytics.md
last_reviewed: '2026-11-15T09:05:56+00:00'
reviewed_against: current implementation
status: Current
---
# Google Analytics

> **Product:** Hakken · **Document type:** Developer guide · **Feature area:** Google Analytics
> **Reviewed:** 15 November 2026, 09:05:56 GMT (Europe/London)
> **Source path:** `docs/developer/google-analytics.md` · **Status:** Current

## Scope and evidence boundary

Google Analytics has a routed frontend, private company connections, report collection, retained data, derived reads and tracking checks. The original connection review was at `d3c105f8ad0fe75660d8b32a372d65be35cd77b1`; the 5 November update checks the changed screen, date, counting and collection modules at `5e5ebd80`. It is not a deployment acceptance record. No Google request, collection run, application session or test suite was executed for this documentation review. Pre-existing working-tree source/configuration changes were preserved; this guide does not validate them.

[PRODUCT.md](../../PRODUCT.md) remains the authority for intent, but its Part Three statement that GA4 is unbuilt disagrees with the modules described here. The [coverage inventory](../index.md#documentation-coverage-inventory) records that discrepancy for manual reconciliation. Do not use this implementation evidence to declare the complete asset P&L, attribution strategy or other planned product work delivered.

## Routes and frontend composition

The section root is `src/app/(dashboard)/app/analytics/page.tsx`. Website pages sit beneath `[siteId]`, where the parameter is a `companyWebsites` identifier. Shared section behavior lives in `_components/useAnalytics.ts`: `ANALYTICS_PAGES` defines the current menu, `analyticsQuery` carries shared filters, and the URL helpers preserve a detail screen's return context. `AnalyticsMenu` renders every entry in `ANALYTICS_PAGES` for each website.

The route family contains Overview, Live, Channels, Campaigns, Funnel, All pages, Conversions, Products, Services, Visits, Tracking health and Connection. Nested routes provide individual page, event, channel and check views. Some route names are retained implementation addresses rather than literal menu labels: Funnel uses `funnel`; `visitors` forwards to `visits`, preserving the query string. Read `ANALYTICS_PAGES` before documenting a menu change from a directory listing alone.

Historical screens use Convex queries and shared list/chart components. `AnalyticsGate` in `AnalyticsNotices.tsx` handles connection prerequisites; the Connection screen handles connecting, property selection, event choices and connected details. Writes use `useAdminAction` and confirmation components. No special connection secret belongs in a browser argument or a URL. The [end-user guide](../end-user/google-analytics.md) explains the workflow without exposing these module boundaries.

## Authorization and tenant ownership

`convex/googleAnalyticsConnect.ts` declares connection changes through `adminMutation` and its status through `tenantQuery`. `beginGoogleAnalyticsConnect` calls `requireMySite`, rejects tracked competitor holds and refuses an unconfigured deployment. `chooseGoogleAnalyticsProperty`, `saveWhatCounts` and `disconnectGoogleAnalytics` also resolve the website through the caller's company relationship. Client-side `canManage` only controls presentation; the mutation builder and ownership check protect the write.

The common boundary is `convex/siteAccess.ts`. `findMySite` reads the hold and compares its `companyId` with the resolved caller company; `requireMySite` fails when that does not match. A global `websites` row may be shared between companies, but private Analytics data is indexed by the company hold. A host or global website identifier is therefore not a substitute for a checked `companyWebsites` identifier.

Historical reads in `googleAnalyticsReads.ts` use `tenantQuery` and `requireMySite`. Realtime and event-funnel actions use tenant-aware actions and server-side target resolution. Keep these checks when adding a new read path, including an Assistant tool: a tool must inherit the authorized conversation company rather than accept a model-supplied company as authority. See [Tenancy Enforcement](./tenancy-enforcement.md) for the platform builders.

## Google sign-in and connection states

`convex/googleConnection.ts` owns the shared Google grant. `newSignInState` creates a random state with a section prefix and hold identifier; pending state is valid for 15 minutes. The authorize and callback endpoints remain `/api/search-console/oauth/authorize` and `/api/search-console/oauth/callback`, including when Analytics initiates the flow. `authorizeLink` builds the server endpoint from `CONVEX_SITE_URL`.

The Google application uses `SEARCH_CONSOLE_GOOGLE_CLIENT_ID` and `SEARCH_CONSOLE_GOOGLE_CLIENT_SECRET`, as defined in `connectorOAuthProviders.ts`. Token encryption requires `CONNECTOR_TOKEN_ENCRYPTION_KEY`; encryption behavior is in `connectorTokenCrypto.ts`. This guide intentionally lists names only. The existence of environment-variable support does not prove that credentials or an OAuth callback have been configured on any deployment.

Analytics initiates read scopes for both sections. `completeSignIn` can adopt the same grant for a waiting Search Console connection while preserving a working connection on another account. `googleConnections` and `googleTokens` hold the shared account and encrypted token material. Grant release checks for remaining use before revocation, because Google can revoke the entire application's account grant rather than an isolated site's token.

`googleAnalyticsConnect.ts` handles CONNECTING, CHOOSING, COUNTING, CONNECTED, NEEDS_RECONNECT and DISCONNECTED states. `chooseGoogleAnalyticsProperty` schedules `readWhatCounts`. That action reads event/address information; `writeWhatCounts` merges it with retained administrator choices. `readFailed` schedules bounded delayed attempts for recoverable failures. Authorization failures that need a person should remain visible rather than becoming an endless retry loop.

## Conversion definitions and consequences

`saveWhatCounts` validates event names against the connection's offered events and address names against its identified addresses. A Hakken value must be finite, non-negative and at most 1,000,000. Values are reporting assumptions in the property's currency. Event counts and Analytics-supplied values remain separate so readers can compute the selected conversion total and prefer Google's supplied value when present.

`googleAnalyticsRows.ts` supplies shared conversion and row calculations. `googleAnalyticsReads.ts` builds historical lists from those helpers rather than independently interpreting event choices. A changed local value can therefore reprice retained history. Changing the counted event set invokes `forgetCountedHistory` for dependent Insights history. Changing included conversion hosts can invalidate collection-derived figures and initiate collection again. Switching the underlying property clears incompatible stored figures before first collection for the new property.

The address model distinguishes traffic belonging to the website from conversions on additional addresses such as a shop or booking service. `utils/analyticsAddresses.ts` owns address classification and conversion selection. Do not broaden the visit filter merely because another address's conversions count. These are measurement semantics, so changes require product agreement under AGENTS.md rather than a documentation-maintenance fix.

Connecting and changing choices insert audit rows with action types such as `GOOGLE_ANALYTICS_CONNECTED` and `GOOGLE_ANALYTICS_COUNTED_CHANGED`. Metadata records the account, property and chosen definitions, never tokens. Initial saving starts `startFirstCollection`; subsequent definition changes can schedule health checks or recollection as appropriate. This is why a connection-setting save is more than a passive preference write.

## Collection, scheduling and quota handling

`googleAnalyticsAgentRun.ts` implements the `GOOGLE_ANALYTICS_COLLECTOR` role. The configured collector schedule drives regular work; first connection can start its website immediately. Each website has its own run, with starts staggered and work divided into scheduled steps. `collectionSteps` records progress, and the role-run system measures activity through progress rather than only the original start time. A whole run is not held inside one action invocation.

`googleAnalyticsJobs.ts` computes day windows and period jobs. Executable constants supersede older explanatory comments: recent daily storage is now 92 days, not the 60 or 90 days still mentioned in some comments. The newest complete day is determined in the property's time zone. New days and the preceding settling days are fetched again; finished calendar periods have settling rules rather than being assumed immutable immediately.

`googleAnalyticsSession.ts` centralizes token access, report requests and recoverable transport behavior. `ask` passes paginated results and quota observations through the API layer, preserving report progress after a partial failure. `googleAnalyticsApi.ts` requests `returnPropertyQuota`. `googleAnalyticsQuota.noteQuota` persists the last allowance and `quotaSeenOf` supplies it to later sessions. `googleAnalyticsBudget.quotaStillSeen` retains hourly observations for ten minutes and daily observations until Google's Pacific calendar day changes.

The budget keeps 2,800 project-hour tokens, 8,000 property-hour tokens, 40,000 daily tokens and 24 threshold-sensitive hourly requests in reserve. These are implementation thresholds, not a promise that external quotas will never change. At the reserve or an hourly refusal, collection waits instead of issuing repeated requests. `afterTheHour` schedules continuation an hour and two minutes later. Website collection and follow-on fills share a 22-hour run window (`RUN_DAY_MS`); unfinished work can wait for a later run after that boundary. Busy-service waits and one token refresh are separate from quota exhaustion. Never use a manual repeated run to bypass the quota boundary.

## Storage, queries and cleanup

`googleAnalyticsSchema.ts` contributes tables through `schema.ts`. `googleAnalyticsConnections` uses `by_hold`, `by_pending_state` and `by_status`. Daily parts in `googleAnalyticsDays` use hold/list/device/day indexes; retained coarser history uses hold/device/grain/start and hold/grain/start indexes. These encode tenant ownership and time-grain access, rather than relying on full-table filtering.

`googleAnalyticsPeriodSlots` and `googleAnalyticsPeriods` hold ready-made lists and their parts, using `by_hold_key` and hold/key/slot indexes. `googleAnalyticsPageSeries` stores page-specific series, while `googleAnalyticsTitles` stores titles keyed by hold/page. `googleAnalyticsLive` stores named event-funnel answers; this table must not be confused with the non-retained realtime response used by the Live page.

`utils/analyticsHistory.ts` defines 92 daily days, a 365-day weekly reach and a 730-day total history reach. Separate history fills in `googleAnalyticsFillAfter.ts` and related collection modules populate older data. A schema's capacity for history is not evidence that the fill finished. Period lists also serve a different purpose from summable daily series: unique people cannot generally be added across days to obtain a year's distinct audience.

`analyticsOverviewPanels` and `analyticsOverviewPagePanels` split Overview reads in `googleAnalyticsOverviewReads.ts`. Detailed page queries are in `googleAnalyticsPageReads.ts`; channel, visitor, product, event, conversion and flow reads have their own modules. Lists use shared searching, sorting and paging. Prefer those modules to adding a second calculation inside a screen or Assistant tool.

`disconnectGoogleAnalytics` marks the connection disconnected, clears pending sign-in material, audits the action, schedules shared-grant release and notifies the hold-page layer. Existing figures remain. `purgeHold` is different: it stops collection and schedules `googleAnalyticsCollect.purgeFigures` to remove connection data in batches when the company no longer holds the website. Keep disconnection and deletion distinct in support advice and tests.

## Live exceptions, health and verification

`askGoogleAnalyticsRealtime` in `googleAnalyticsRealtime.ts` asks Google directly through a tenant action. The frontend's `liveTiming.ts` limits requests to once a minute while visible, pauses after 30 untouched minutes and avoids overlapping requests. Realtime covers all countries and is not stored. `googleAnalyticsLive.askEventFunnel` is the other interactive report path; it uses a named saved answer for the requested event funnel. Do not claim all Analytics screens are free of external calls.

`googleAnalyticsHealth.ts` derives checks from collected data, stores results on the connection and notifies super administrators when a check starts failing. Tracking-health screens only read those saved results. A passing checklist is evidence about implemented checks on retained data, not comprehensive measurement certification or automatic repair.

Relevant verification sources include `googleAnalyticsConnect.test.ts` for permissions, shared sign-in, event/address choices and disconnect cleanup; `googleAnalyticsFills.test.ts` for continuation and old-history work; `googleAnalyticsHealth.test.ts` for check behavior; and the overview, page-series, product, conversion, load and look tests in the same feature family. These tests were inspected selectively, not executed in this run. Any future code change still needs the repository's normal gates, suitable fixed clocks and quota-safe mocks; documentation review authorizes none of the live collection operations.

## November screen, counting and custom-date implementation

The section now shares seven named periods from `utils/calendarPeriods.ts`: the four week/month choices and rolling `last3Months`, `last6Months`, `last12Months`. `periodSpan` anchors rolling spans to the newest held source day. `spanBefore` uses the previous block of months; `customSpans` uses the same number of immediately preceding days. Chart defaults are day for week/month, week for three/six months and month for twelve. `useCalendarPeriod.ts` holds the opening-period context and URL parsing; obsolete quarter bookmarks fall back to the opening selection. `useAnalytics.ts` preserves `period`, `from`, `to`, country, device and step across routes.

Custom dates went from this section on 18 December 2026 (Anthony: "lets remove this from this section for now"). `prepareAnalyticsCustom`, which asked Google for their lists while someone waited, is gone; the reads still accept a `custom_from_to` key, so they can come back, and lists held from before are cleared a day after they were asked. An event's funnel ("People who converted after it") came off the screen the same day ("move to overnight"): `googleAnalyticsActionFunnels.ts` asks for every period, device and home country inside the nightly run, last of all, keeping a fifth of the allowance Google gives funnels apart from its other reports. `src/analytics-asks-drift.test.ts` fails a Google Analytics screen that asks Google for anything but Live.

The daily collector and older-history fill now use `RUN_DAY_MS` of 22 hours in `googleAnalyticsBudget.ts`; allowance reserves and the hour-plus-two-minute continuation remain. `googleAnalyticsQuotaActions.readAllowance` is itself a provider-reading operator action. Inspecting its source is safe documentation work; executing it would be a live operation requiring separate task authority. Nothing in this review measures external quotas or certifies a completed collection.

`googleAnalyticsConversionsMap.ts` builds map groups, cells and page drilldown from the same counted events and hold scope. `googleAnalyticsRows.ts`, list packing and schema fields distinguish event occurrences from event-performing visits. Newer rows carry those visit counts, while helpers can fall back to older event counts. Preserve that compatibility distinction when interpreting historical rates; absence of a new field is not proof a rebuild occurred. `googleAnalyticsLandingKinds.ts` and `googleAnalyticsPageKindViews.ts` provide Classification-based reporting. `googleAnalyticsOnward.ts` reads retained landingOnward rows and leaves missing data distinct from an observed no-onward result.

`googleAnalyticsShopSteps.saveShopSteps` uses `adminMutation` plus `requireMySite`, requires a shop connection, de-duplicates up to eight steps, rejects a sale also named as a step, excludes automatic events and caps event-name length at 100 characters. It persists `shopSteps`/`shopSale` on the private connection and writes `GOOGLE_ANALYTICS_SHOP_STEPS_CHANGED`. The helper's recorded-event defaults are distinct from a promise that every submitted custom name was observed. This setting changes report interpretation; the documentation pass did not save it.

`googleAnalyticsPageBoxes` supplies product quantities and entry-visit outcome boxes separately from `analyticsPage`. Page detail reads its story/boxes in separate parts, also exposed through `analyticsPartsOf` to Assistant tools. Product matching and item counts live in `googleAnalyticsProductReads`; Visits uses `googleAnalyticsVisitorReads`. All pages adds website totals and full-list extreme movers with `ALL_PAGES_ORDERS`, independently of its visible table page. Its map remains a bounded presentation. Consult the actual query's caps before claiming an export or top list is exhaustive.

The shared eye receives query answers plus child panel parts, rather than making Google requests. Its Live comparison is calculated by `googleAnalyticsLiveUsual.ts` from retained last-month figures. The active screen contracts in `utils/sees/screenEntries/googleAnalytics.ts` prohibit money claims and specify each screen's parts; these are not substitutes for the queries. See [What Hakken Sees](./what-hakken-sees-guide.md) for run/credit/checker details.

Relevant changed tests include `googleAnalyticsConversionsMap.test.ts`, `googleAnalyticsProductPage.test.ts`, `googleAnalyticsProducts.test.ts`, `googleAnalyticsReads.test.ts` and `googleAnalyticsRows.test.ts`, plus period/own-findings fixtures. They provide local test contracts, not executed results in this pass. Retention and disconnection caveats above remain; the new UI does not confer cross-company access or prove external live acceptance.

## Services from saved page figures

The `[siteId]/services/page.tsx` route uses `googleAnalyticsServiceReads.analyticsServices`. The tenant query calls `readServices` and checks ownership with `requireMySite`. Tracked holds return no connection. The reader needs a connected property with a newest day, a `SERVICE` classification, and a saved current page slot. These checks drive separate no-connection, no-services and collecting states. The menu lists the route even when those checks fail. `analyticsHasServices` remains exported, but the current menu does not call it.

The reader uses saved `page` and `landing` rows for the current and preceding slots. It decodes saved page references by hold and groups the two trailing-slash forms of an address. Page rows count visits and events on the page. Landing rows count visits that started there. The same visit can count on more than one service page. A missing device page slot falls back to every device and sets `everyDevice`. The split by landing channel is available only when the request is for every device. The output keeps up to 1,000 ranked services, including those with prior visits and none now. `analyticsServiceDays` reads saved series for up to 50 requested service groups. Both paths read saved Analytics data.

`utils/serviceGroups.ts:openingSplit` defines the opening group lines shared by the page, the eye and Ask Hakken. When the page switches grouping choices, read the labels supplied for that view. `assistantServiceReads.ts:servicesForAssistant` uses the same data reader, with a named service and saved series for detail. The eye sends `servicesEyeData` from the screen. See `googleAnalyticsServiceReads.test.ts`, `servicesPage.test.tsx` and `utils/sees/servicesPeriods.test.ts` for local test coverage. This documentation pass read the sources and did not run those tests.
