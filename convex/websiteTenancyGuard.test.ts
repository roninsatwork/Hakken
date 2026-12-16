import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

/**
 * Nothing starts from a website and walks outward to its watchers.
 *
 * A `websites` row is shared — one host is stored once for everyone tracking
 * it — so the record implicitly knows that a company and its rival both watch
 * the same site. Tenancy lives only on the join row, `companyWebsites`, which
 * records both a company's own sites and the ones it tracks, and the leak is
 * not a missing check but a *direction*:
 * a query that reads a website and then finds who holds it has already crossed
 * the line, and filtering afterwards is one careless edit from not filtering.
 *
 * So the rule is structural. Two files may read the `websites` table: the one
 * that owns the records, and the one helper that resolves a host through a
 * company's own holdings. Everything else takes a website id it was already
 * entitled to.
 *
 * Read as source in the house style, the same way
 * `no-client-specific-fallbacks` reads it. A rule that lives in a reviewer's
 * memory is a rule that lasts until the reviewer is busy.
 */

const CONVEX = join(process.cwd(), "convex");

/**
 * The two files allowed to query `websites` directly.
 *
 * `websites.ts` owns the records: creating them, listing them for a super
 * admin, and deleting them. Its cross-company reads are the deliberate
 * exception and are super-admin-only by their own gate.
 *
 * `seoTools.ts` holds `requireCompanyWebsite`, the one door that turns a host
 * into a website id, and it does so by proving the caller's own join row
 * first. May shrink, never grow.
 */
const ALLOWED = new Set(["websites.ts", "seoTools.ts"]);

/** `.query("websites")` and nothing cleverer — the direction, not the intent. */
const READS_WEBSITES = /\.query\(\s*["']websites["']\s*\)/;

describe("the shared website record stays behind its join rows", () => {
  const files = readdirSync(CONVEX, { recursive: true, encoding: "utf8" })
    .filter((file) =>
      file.endsWith(".ts")
      && !file.endsWith(".test.ts")
      && !file.startsWith("_generated"));

  test("the guard read the backend", () => {
    // A rule that reads nothing passes exactly as happily as one that works.
    expect(files.length).toBeGreaterThan(200);
  });

  test("only the record's owner and the entitlement helper read it", () => {
    const offenders = files.filter((file) => {
      if (ALLOWED.has(file)) return false;
      return READS_WEBSITES.test(readFileSync(join(CONVEX, file), "utf8"));
    });

    expect(
      offenders,
      "Take a websiteId you were already entitled to, or go through "
      + "requireCompanyWebsite in seoTools.ts. Reading `websites` and then "
      + "working out who holds it is how one customer's competitor list "
      + "reaches another.",
    ).toEqual([]);
  });

  test("the helper the rule depends on is still there", () => {
    // The allowlist above is only safe while this exists and still resolves
    // through a company's own rows.
    const source = readFileSync(join(CONVEX, "seoTools.ts"), "utf8");

    expect(source).toContain("export async function requireCompanyWebsite");
    expect(source).toContain('.query("companyWebsites")');
    // Entitlement is what the company holds, owned or tracked, and nothing
    // else. It walked a shared competition graph for a while, so a rival
    // another company had asserted against a shared host was entitled too —
    // and this door is what lets the agent ask for a pull, so that assertion
    // could spend this company's money. The graph itself went on 2026-09-28.
    expect(source).not.toMatch(/websiteRivals/);
  });
});

/**
 * The second rule: a company's lists are its own.
 *
 * Anthony, 2026-09-25: *"If I track a keyword that's related to the company,
 * other people should not see what I am tracking."* That reversed the rule of
 * 2026-09-22, which put one list of searches and questions on the host for
 * every company watching it (docs/plans/active/private-tracking-lists-plan.md).
 *
 * So the lists, and the AI lines worked out from them, carry the hold they
 * belong to, and every screen reads them through it. Two checks, one on the
 * shape of the rows and one on the direction of every read:
 *
 * - the list tables and the AI lines name their hold;
 * - a read of them that is not through a hold (`by_hold…`) happens only in
 *   the writers and purges that must find everyone who asked, which show
 *   nothing to anybody. A query that reads a list by website, search or
 *   question is one careless edit from showing another company's.
 *
 * Read as source, like the first rule: a field or an index added in a hurry is
 * exactly how it would be lost.
 */
describe("a company's lists are read only through its own hold", () => {
  const schemaSource = [
    readFileSync(join(CONVEX, "schema.ts"), "utf8"),
    readFileSync(join(CONVEX, "siteSchema.ts"), "utf8"),
  ].join("\n");

  /** The table body: from its declaration to its first index, which every one of them has. */
  const bodyOf = (table: string) => {
    const start = schemaSource.indexOf(`${table}: defineTable({`);
    expect(start, `${table} is not in the schema. If it was renamed, rename it here too.`).toBeGreaterThan(-1);
    const end = schemaSource.indexOf(".index(", start);
    return schemaSource.slice(start, end > start ? end : start + 2000);
  };

  test.each(["websiteQuestions", "websiteKeywords", "siteListAiDays", "siteListQuestions", "siteListAiSummary"])("%s names the hold it belongs to", (table) => {
    expect(bodyOf(table), `${table} must carry companyWebsiteId, the hold its list belongs to.`)
      .toMatch(/\bcompanyWebsiteId: /);
  });

  /**
   * The files that may read the lists across companies: the writers that file
   * a result for everyone who asked, the purges, and the migrations. None of
   * them returns what it reads to a screen. May shrink, never grow.
   */
  const ACROSS_COMPANIES = new Set([
    "seoKeywordChecks.ts",
    "websiteTrackingStats.ts",
    "siteKeywordList.ts",
    "websitePurge.ts",
    "privateListsMigration.ts",
    "websiteTrackingStatsMigration.ts",
  ]);

  const READS_A_LIST = /\.query\(\s*["'](websiteQuestions|websiteKeywords|siteListAiDays|siteListQuestions|siteListAiSummary)["']\s*\)([\s\S]{0,200})/g;

  test("every other read of a list goes through a hold", () => {
    const files = readdirSync(CONVEX, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts") && !file.startsWith("_generated"));
    expect(files.length).toBeGreaterThan(200);

    const offenders = files.flatMap((file) => {
      const source = readFileSync(join(CONVEX, file), "utf8");
      return Array.from(source.matchAll(READS_A_LIST)).flatMap((match) => {
        const index = /withIndex\(\s*["']([a-z_]+)["']/.exec(match[2])?.[1] ?? "(no index)";
        if (index.startsWith("by_hold") || ACROSS_COMPANIES.has(file)) return [];
        return [`${file}: ${match[1]} read by ${index}`];
      });
    });
    expect(
      offenders,
      "A list read by website, search or question outside the writers and purges. Read a company's "
      + "list through its hold with holdLists.ts, so no screen can reach another company's.",
    ).toEqual([]);
  });
});

/**
 * The third rule: a website's Search Console is its company's alone
 * (docs/plans/active/search-console-plan.md §3). Unlike what is collected
 * about a host, Google's figures for a site belong to whoever connected it —
 * another company holding the same host has no right to them — so every table
 * names the hold it belongs to, and is read through it.
 *
 * The connection is also found by its sign-in's state (the return from
 * Google) and by its status (the daily job). Those lookups live in the two
 * Search Console modules and show nothing to anybody. Its Google sign-in is
 * shared with Google Analytics, and guarded below with Analytics' tables.
 */
describe("Search Console is read only through the company's own hold", () => {
  const schemaSource = readFileSync(join(CONVEX, "searchConsoleSchema.ts"), "utf8");
  const files = readdirSync(CONVEX, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts") && !file.startsWith("_generated"));

  const TABLES = [
    "searchConsoleConnections",
    "searchConsoleDays",
    "searchConsoleLists",
    "searchConsolePeriods",
    "searchConsoleSeen",
    "searchConsoleSeenDays",
    "searchConsoleTracked",
    "searchConsoleWeeks",
    // Each page's clicks a week, for the SEO Report (7 December 2026).
    "searchConsolePageWeeks",
    // Each page's clicks a month, for Insights (16 December 2026).
    "searchConsolePageMonths",
    "searchConsoleRuns",
    // Each keyword the daily lines hold, once a month (keep-less-history-plan.md, part 8.3).
    "searchConsoleKeywordBooks",
    // Each build's book of the ready-made lists, and which build each list is read from (core-data plan §5.1).
    "searchConsolePeriodBooks",
    "searchConsolePeriodUses",
  ];

  test.each(TABLES)("%s names the hold it belongs to", (table) => {
    const start = schemaSource.indexOf(`${table}: defineTable({`);
    expect(start, `${table} is not in searchConsoleSchema.ts. If it was renamed, rename it here too.`).toBeGreaterThan(-1);
    const body = schemaSource.slice(start, schemaSource.indexOf(".index(", start));
    expect(body, `${table} must carry companyWebsiteId, the hold it belongs to.`).toMatch(/\bcompanyWebsiteId: /);
  });

  // Shared Google OAuth checks the pending state, then verifies the starter's
  // live company, role and hold before it can use or save the grant.
  const MODULES = new Set(["searchConsoleConnect.ts", "searchConsoleSync.ts", "googleConnection.ts"]);
  const LOOKUPS = new Set(["by_pending_state", "by_status"]);
  const READS = new RegExp(`\\.query\\(\\s*["'](${TABLES.join("|")})["']\\s*\\)([\\s\\S]{0,200})`, "g");

  test("every read goes through a hold, but the connection's own lookups", () => {
    expect(files.length).toBeGreaterThan(200);
    const offenders = files.flatMap((file) => {
      const source = readFileSync(join(CONVEX, file), "utf8");
      return Array.from(source.matchAll(READS)).flatMap((match) => {
        const index = /withIndex\(\s*["']([a-z_]+)["']/.exec(match[2])?.[1] ?? "(no index)";
        if (index.startsWith("by_hold") || (MODULES.has(file) && LOOKUPS.has(index))) return [];
        return [`${file}: ${match[1]} read by ${index}`];
      });
    });
    expect(
      offenders,
      "A Search Console read that is not through the company's hold. Find the site with requireMySite "
      + "and read by its hold, so no screen can reach another company's Search Console.",
    ).toEqual([]);
  });

});

/**
 * The same rule for Google Analytics and the Google sign-in it shares with
 * Search Console (docs/plans/active/google-analytics-plan.md §3, §4.6): every
 * table names the owned hold it belongs to and is read through it. The sign-in
 * is also found by its Google account (whether a grant is still in use before
 * it is revoked) and Analytics' connection by its sign-in's state and its
 * status (the daily job) — lookups in the modules that sign in and collect,
 * which show nothing to anybody. The tokens are read by `googleConnection.ts`
 * alone.
 */
describe("Google Analytics and the Google sign-in are read only through the company's own hold", () => {
  const sources = ["googleSchema.ts", "googleAnalyticsSchema.ts"].map((file) => readFileSync(join(CONVEX, file), "utf8")).join("\n");
  const files = readdirSync(CONVEX, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts") && !file.startsWith("_generated"));

  const TABLES = [
    "googleConnections",
    "googleTokens",
    "googleAnalyticsConnections",
    // What Google last said is left, a row a website (2026-12-02).
    "googleAnalyticsQuotaSeen",
    // The website's page numbers, shared by both sections (§10, Q11).
    "holdPageAddresses",
    "googleAnalyticsDays",
    "googleAnalyticsPeriodSlots",
    "googleAnalyticsPeriods",
    "googleAnalyticsLive",
  ];

  test.each(TABLES.filter((table) => table !== "googleTokens"))("%s names the hold it belongs to", (table) => {
    const start = sources.indexOf(`${table}: defineTable({`);
    expect(start, `${table} is not in googleSchema.ts or googleAnalyticsSchema.ts. If it was renamed, rename it here too.`).toBeGreaterThan(-1);
    expect(sources.slice(start, sources.indexOf(".index(", start))).toMatch(/\bcompanyWebsiteId: /);
  });

  const LOOKUPS: Record<string, ReadonlySet<string>> = {
    "googleConnection.ts": new Set(["by_account", "by_connection", "by_pending_state"]),
    "googleAnalyticsConnect.ts": new Set(["by_pending_state"]),
    "googleAnalyticsAgentRun.ts": new Set(["by_status"]),
  };
  const READS = new RegExp(`\\.query\\(\\s*["'](${TABLES.join("|")})["']\\s*\\)([\\s\\S]{0,200})`, "g");

  test("every read goes through a hold, but the sign-in's and the collection's own lookups", () => {
    const offenders = files.flatMap((file) => {
      const source = readFileSync(join(CONVEX, file), "utf8");
      return Array.from(source.matchAll(READS)).flatMap((match) => {
        const index = /withIndex\(\s*["']([a-z_]+)["']/.exec(match[2])?.[1] ?? "(no index)";
        if (index.startsWith("by_hold") || LOOKUPS[file]?.has(index)) return [];
        return [`${file}: ${match[1]} read by ${index}`];
      });
    });
    expect(
      offenders,
      "A Google Analytics or Google sign-in read that is not through the company's hold. Find the site "
      + "with requireMySite and read by its hold, so no screen can reach another company's.",
    ).toEqual([]);
  });

  test("the tokens are read by the shared sign-in alone", () => {
    const readers = files.filter((file) => /\.query\(\s*["']googleTokens["']\s*\)/.test(readFileSync(join(CONVEX, file), "utf8")));
    expect(readers).toEqual(["googleConnection.ts"]);
  });
});

/**
 * Bing Webmaster Tools, as Search Console and Analytics (docs/plans/active/
 * bing-webmaster-plan.md §3): every table names the owned hold it belongs to
 * and is read through it. The connection is also found by its sign-in's state
 * and by its status (the daily run), and its keys by the connection — lookups
 * in the modules that sign in and collect, which show nothing to anybody.
 */
describe("Bing Webmaster is read only through the company's own hold", () => {
  const source = readFileSync(join(CONVEX, "bingWebmasterSchema.ts"), "utf8");
  const files = readdirSync(CONVEX, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts") && !file.startsWith("_generated"));
  const TABLES = ["bingConnections", "bingTokens", "bingDays", "bingWeeks", "bingKeywordBooks", "bingPeriods", "bingPageChecks", "bingLive"];

  test.each(TABLES)("%s names the hold it belongs to", (table) => {
    const start = source.indexOf(`${table}: defineTable({`);
    expect(start, `${table} is not in bingWebmasterSchema.ts. If it was renamed, rename it here too.`).toBeGreaterThan(-1);
    expect(source.slice(start, source.indexOf(".index(", start))).toMatch(/\bcompanyWebsiteId: /);
  });

  const LOOKUPS: Record<string, ReadonlySet<string>> = {
    "bingWebmasterConnect.ts": new Set(["by_pending_state", "by_connection"]),
    "bingWebmasterAgentRun.ts": new Set(["by_status"]),
  };
  const READS = new RegExp(`\\.query\\(\\s*["'](${TABLES.join("|")})["']\\s*\\)([\\s\\S]{0,200})`, "g");

  test("every read goes through a hold, but the sign-in's and the collection's own lookups", () => {
    const offenders = files.flatMap((file) => Array.from(readFileSync(join(CONVEX, file), "utf8").matchAll(READS)).flatMap((match) => {
      const index = /withIndex\(\s*["']([a-z_]+)["']/.exec(match[2])?.[1] ?? "(no index)";
      if (index.startsWith("by_hold") || LOOKUPS[file]?.has(index)) return [];
      return [`${file}: ${match[1]} read by ${index}`];
    }));
    expect(offenders, "A Bing Webmaster read that is not through the company's hold. Find the site with requireMySite and read by its hold.").toEqual([]);
  });

  test("the keys are read by the Bing sign-in and its clearing alone", () => {
    const readers = files.filter((file) => /\.query\(\s*["']bingTokens["']\s*\)/.test(readFileSync(join(CONVEX, file), "utf8")));
    expect(readers.sort()).toEqual(["bingWebmasterCollect.ts", "bingWebmasterConnect.ts"]);
  });
});

/**
 * The fourth rule: what a company calls a website, and what it says its own
 * business is, are its own (docs/plans/active/company-level-website-facts-plan.md).
 * Anthony, 2026-09-28: *"i think these need to be set at the company level"* —
 * until then they sat on the shared website record, set once for everyone
 * watching the host.
 *
 * A profile names its hold and is read through it. The one read across
 * companies is the answer parser's: an answer is bought once, read against
 * every name any company holds, and each company counts only its own names'
 * mentions (`answersSeenBy`, `holdNamedIn`). Nothing else may read them by
 * website or across companies — that read is one careless edit from printing
 * another company's names for a shared competitor.
 */
describe("a company's names and profile for a website are its own", () => {
  const schemaSource = readFileSync(join(CONVEX, "holdProfileSchema.ts"), "utf8");
  const files = readdirSync(CONVEX, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts") && !file.startsWith("_generated"));

  test("a profile names the hold it belongs to", () => {
    const start = schemaSource.indexOf("holdProfiles: defineTable({");
    expect(start, "holdProfiles is not in holdProfileSchema.ts. If it was renamed, rename it here too.").toBeGreaterThan(-1);
    expect(schemaSource.slice(start, schemaSource.indexOf(".index(", start))).toMatch(/\bcompanyWebsiteId: /);
  });

  test("every read goes through a hold, but the answer parser's one", () => {
    expect(files.length).toBeGreaterThan(200);
    const reads = /\.query\(\s*["']holdProfiles["']\s*\)([\s\S]{0,200})/g;
    const offenders = files.flatMap((file) => Array.from(readFileSync(join(CONVEX, file), "utf8").matchAll(reads))
      .flatMap((match) => {
        const index = /withIndex\(\s*["']([a-z_]+)["']/.exec(match[1])?.[1] ?? "(no index)";
        if (index === "by_hold" || (file === "holdProfiles.ts" && index === "by_has_brand_names")) return [];
        return [`${file}: holdProfiles read by ${index}`];
      }));
    expect(
      offenders,
      "A profile read that is not through the company's hold. Read one with holdProfileOf or "
      + "holdBrandNames in holdProfiles.ts, so no screen can reach another company's names.",
    ).toEqual([]);
  });

  test("its key topics and their readings are read only through a hold", () => {
    const reads = /\.query\(\s*["'](keyTopics|keyTopicReads)["']\s*\)([\s\S]{0,200})/g;
    const found = files.flatMap((file) => Array.from(readFileSync(join(CONVEX, file), "utf8").matchAll(reads))
      .map((match) => `${match[1]} by ${/withIndex\(\s*["']([a-z_]+)["']/.exec(match[2])?.[1] ?? "(no index)"}`));
    expect([...new Set(found)].sort(), "Read a website's key topics with keyTopicsOf in keyTopics.ts.").toEqual(["keyTopicReads by by_hold_kind", "keyTopics by by_hold"]);
  });

  test("the shared website record carries none of them", () => {
    const websites = readFileSync(join(CONVEX, "schema.ts"), "utf8");
    const start = websites.indexOf("websites: defineTable({");
    expect(start).toBeGreaterThan(-1);
    const body = websites.slice(start, websites.indexOf(".index(", start));
    expect(body, "The shared website record is the same for every company watching it: names and profile belong on holdProfiles.")
      .not.toMatch(/\b(brandNames|sector|marketLabel|businessDescription): /);
  });
});

/**
 * The fifth rule: a fan-out query's first check is its company's own record
 * (docs/plans/active/fan-out-opt-in-plan.md). The check itself is filed
 * against the website for everyone, like any search's; the record of who
 * asked is what lets a company read the result (`holdFirstCheck`), so it
 * names its hold and is read through it — but by the filing, which finds
 * every website a check answers for and shows nothing to anybody.
 */
describe("a fan-out query's first check is read only through its company's own hold", () => {
  const schemaSource = readFileSync(join(CONVEX, "fanOutSchema.ts"), "utf8");
  const files = readdirSync(CONVEX, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts") && !file.startsWith("_generated"));

  test("the record names the hold it belongs to", () => {
    const start = schemaSource.indexOf("fanOutFirstChecks: defineTable({");
    expect(start, "fanOutFirstChecks is not in fanOutSchema.ts. If it was renamed, rename it here too.").toBeGreaterThan(-1);
    expect(schemaSource.slice(start, schemaSource.indexOf(".index(", start))).toMatch(/\bholdId: /);
  });

  test("every read goes through a hold, but the filing's", () => {
    expect(files.length).toBeGreaterThan(200);
    const reads = /\.query\(\s*["']fanOutFirstChecks["']\s*\)([\s\S]{0,200})/g;
    const offenders = files.flatMap((file) => Array.from(readFileSync(join(CONVEX, file), "utf8").matchAll(reads))
      .flatMap((match) => {
        const index = /withIndex\(\s*["']([a-z_]+)["']/.exec(match[1])?.[1] ?? "(no index)";
        if (index.startsWith("by_hold") || (file === "seoKeywordChecks.ts" && index === "by_pull")) return [];
        return [`${file}: fanOutFirstChecks read by ${index}`];
      }));
    expect(
      offenders,
      "A first check read that is not through the company's hold. Read one with holdFirstCheck in holdLists.ts, "
      + "so no screen can show a company another company's fan-out queries.",
    ).toEqual([]);
  });
});

/**
 * The sixth rule: which businesses are a company's offices and rivals, what
 * it typed into Find, and its Local menu numbers are its own
 * (docs/plans/active/discovery-local-reputation-ai-plan.md, §3 rule 1). The
 * businesses themselves are the platform's (`listings`), read by anyone; the
 * company's links to them are read through its hold — but by the filing and
 * the sweeps, which find everyone watching a business to tell their menus, or
 * to keep it, and show nothing to anybody. May shrink, never grow.
 */
describe("a company's Local links are read only through its own hold", () => {
  const schemaSource = readFileSync(join(CONVEX, "localSchema.ts"), "utf8");
  const files = readdirSync(CONVEX, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts") && !file.startsWith("_generated"));
  const PRIVATE = ["holdListings", "listingFinds", "localSummaries", "reviewReplyDrafts"];
  const ACROSS = new Map([
    ["localSummaries.ts", new Set(["by_listing"])],
    ["localSweep.ts", new Set(["by_listing"])],
    ["localFiling.ts", new Set(["by_pull"])],
    ["siteLocalListings.ts", new Set(["by_pull"])],
    ["localReviews.ts", new Set(["by_listing"])],
    ["reviewJudging.ts", new Set(["by_listing"])],
  ]);

  test.each(PRIVATE)("%s names the hold it belongs to", (table) => {
    const start = schemaSource.indexOf(`${table}: defineTable({`);
    expect(start, `${table} is not in localSchema.ts. If it was renamed, rename it here too.`).toBeGreaterThan(-1);
    expect(schemaSource.slice(start, schemaSource.indexOf(".index(", start))).toMatch(/\bcompanyWebsiteId: /);
  });

  test("every other read goes through a hold", () => {
    expect(files.length).toBeGreaterThan(200);
    const reads = /\.query\(\s*["'](holdListings|listingFinds|localSummaries|reviewReplyDrafts)["']\s*\)([\s\S]{0,200})/g;
    const offenders = files.flatMap((file) => Array.from(readFileSync(join(CONVEX, file), "utf8").matchAll(reads))
      .flatMap((match) => {
        const index = /withIndex\(\s*["']([a-z_]+)["']/.exec(match[2])?.[1] ?? "(no index)";
        if (index.startsWith("by_hold") || ACROSS.get(file)?.has(index)) return [];
        return [`${file}: ${match[1]} read by ${index}`];
      }));
    expect(
      offenders,
      "A company's Local links read other than through its hold, outside the filing and the sweeps. "
      + "Read them by the website's hold, so no screen can show one company another's offices or rivals.",
    ).toEqual([]);
  });
});

/**
 * A website's cited pages are kept a row per question (`siteCitedPages`), and the answers are shared, so the rows of a
 * page carry the questions of every company tracking the website. A read by question takes the company's own
 * questions; a read by page must keep only theirs (`askedQuestions`, read through the hold), or a screen shows one
 * company the words of another's questions. On 16 December 2026 Generative Search's page screen did exactly that.
 */
describe("a page's cited rows are read only for the company's own questions", () => {
  const files = readdirSync(CONVEX, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts") && !file.startsWith("_generated"));

  /** The filing that recounts the rows for everyone, and the purge. Neither shows a row to anybody. May shrink, never grow. */
  const ACROSS_COMPANIES = new Set(["siteRankings.ts", "websitePurge.ts"]);

  test("every read by page or address keeps to the company's own questions", () => {
    // Each read judged on its own: its own statement keeps only the company's prompts before it stops reading
    // (`q.field("prompt")`), so another company's rows never use up its rows, and its function read the company's
    // questions (`askedQuestions`). The audit of 16 December 2026 found a file-wide look passed a read that didn't.
    const offenders = files.flatMap((file) => {
      if (ACROSS_COMPANIES.has(file)) return [];
      const source = readFileSync(join(CONVEX, file), "utf8");
      return Array.from(source.matchAll(/\.query\(\s*["']siteCitedPages["']\s*\)([\s\S]{0,400})/g))
        .filter((match) => /withIndex\(\s*["']by_site_(page|url)["']/.test(match[1]))
        .flatMap((match) => {
          const statement = match[1].split(/\.take\(|\.collect\(|\.first\(|\.paginate\(/)[0];
          const before = source.slice(Math.max(0, (match.index ?? 0) - 2000), match.index);
          const own = /q\.field\(\s*["']prompt["']\s*\)/.test(statement) && /\baskedQuestions\(/.test(before.slice(before.lastIndexOf("async function") >= 0 ? before.lastIndexOf("async function") : 0));
          return own ? [] : [`${file}:${source.slice(0, match.index).split("\n").length}: siteCitedPages read by page without keeping to the company's questions first`];
        });
    });
    expect(
      offenders,
      "A page's cited rows hold every company's questions. Keep only the company's own (askedQuestions in siteFigures.ts, "
      + "through its hold), as citedPagesOf and Generative Search's page screen do.",
    ).toEqual([]);
  });
});
