import { vi } from "vitest";

/**
 * A Google Analytics property faked at the network, for the tests of its
 * collection and its screens' reads (docs/plans/active/google-analytics-plan.md
 * §4, §5): a log of visits answered as the Data API answers — split by the
 * dimensions asked, filtered by address, event, country and dates, added up. Nothing
 * reaches Google.
 */

export const PROPERTY = "properties/312456789";
export const NEWEST = "2026-10-08";

function shiftDay(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** One line of the fake property's log: a day's visits on one device, channel, source, landing page and page. */
export type Visit = {
  date: string;
  device: string;
  channel: string;
  source: string;
  landing: string;
  page: string;
  host?: string;
  /** Google's two-letter `countryId`: the United Kingdom unless a test says otherwise. */
  country?: string;
  /** The page's title: "Title of <page>" unless a test says otherwise. */
  title?: string;
  /** The page viewed just before (`pageReferrer`): none unless a test says otherwise. */
  referrer?: string;
  /** A shop's products on the line (§18.6.6): each looked at, added to the basket, bought, and its revenue. */
  items?: Array<{ name: string; category: string; viewed: number; added: number; bought: number; revenue: number }>;
  /** Who the visitors were (§18.6.6): new, on Chrome and Windows, their age, gender and interests unknown, unless a test says otherwise. */
  visitor?: "new" | "returning";
  browser?: string;
  system?: string;
  age?: string;
  gender?: string;
  interest?: string;
  /** The channel that first brought the visitor (`firstUserDefaultChannelGroup`, Insights I35): the visit's own unless a test says otherwise. */
  firstChannel?: string;
  /** A tagged link's campaign, medium and words (`utm_campaign`, `utm_medium`, `utm_term`): none unless a test says otherwise. */
  campaign?: string;
  medium?: string;
  term?: string;
  /**
   * What the line's events were about (§18.6.5): the link a click followed,
   * the file downloaded, the words searched, how far a scroll went, the video.
   * Each of the line's events carries it.
   */
  about?: Partial<Record<"linkUrl" | "fileName" | "searchTerm" | "percentScrolled" | "videoTitle", string>>;
  sessions: number;
  engaged: number;
  seconds: number;
  views: number;
  purchases?: number;
  revenue?: number;
  events?: Record<string, [number, number]>;
};

/**
 * A day's own fields, worked out once for each day: each ask reads every line of the log, and a collection asks hundreds
 * of times (a tenth of a collection's time was spent here, 2026-11-04).
 */
const DAY_FIELDS = new Map<string, { date: string; dayOfWeek: string; hour: string; yearMonth: string; isoYearIsoWeek: string }>();
function dayFields(day: string) {
  let held = DAY_FIELDS.get(day);
  if (!held) {
    const at = Date.parse(`${day}T00:00:00Z`);
    // Google's ISO week, `202641`: the week of the year's Thursday, Monday to Sunday.
    const thursday = at + (3 - ((new Date(at).getUTCDay() + 6) % 7)) * 86_400_000;
    const year = new Date(thursday).getUTCFullYear();
    const week = Math.floor((thursday - Date.UTC(year, 0, 1)) / (7 * 86_400_000)) + 1;
    held = {
      date: day.replaceAll("-", ""),
      // Google's day of the week: 0 is Sunday.
      dayOfWeek: String(new Date(at).getUTCDay()),
      // Google's hour of the day, "00" to "23": every visit of a day at one hour, 9am to 4pm by its day of the month.
      hour: String(9 + (Number(day.slice(8, 10)) % 8)).padStart(2, "0"),
      yearMonth: day.slice(0, 7).replace("-", ""),
      isoYearIsoWeek: `${year}${String(week).padStart(2, "0")}`,
    };
    DAY_FIELDS.set(day, held);
  }
  return held;
}

const FIELD: Record<string, (visit: Visit) => string> = {
  date: (visit) => dayFields(visit.date).date,
  dayOfWeek: (visit) => dayFields(visit.date).dayOfWeek,
  hour: (visit) => dayFields(visit.date).hour,
  yearMonth: (visit) => dayFields(visit.date).yearMonth,
  isoYearIsoWeek: (visit) => dayFields(visit.date).isoYearIsoWeek,
  deviceCategory: (visit) => visit.device,
  sessionDefaultChannelGroup: (visit) => visit.channel,
  firstUserDefaultChannelGroup: (visit) => visit.firstChannel ?? visit.channel,
  firstUserSource: (visit) => visit.source,
  sessionSource: (visit) => visit.source,
  landingPage: (visit) => visit.landing,
  pagePath: (visit) => visit.page,
  hostName: (visit) => visit.host ?? "www.acme-shop.test",
  countryId: (visit) => visit.country ?? "GB",
  pageTitle: (visit) => visit.title ?? `Title of ${visit.page}`,
  pageReferrer: (visit) => visit.referrer ?? "",
  newVsReturning: (visit) => visit.visitor ?? "new",
  browser: (visit) => visit.browser ?? "Chrome",
  operatingSystem: (visit) => visit.system ?? "Windows",
  userAgeBracket: (visit) => visit.age ?? "unknown",
  userGender: (visit) => visit.gender ?? "unknown",
  brandingInterest: (visit) => visit.interest ?? "unknown",
  sessionCampaignName: (visit) => visit.campaign ?? (visit.channel === "Direct" ? "(direct)" : "(organic)"),
  sessionMedium: (visit) => visit.medium ?? "(none)",
  sessionManualTerm: (visit) => visit.term ?? "(not set)",
  linkUrl: (visit) => visit.about?.linkUrl ?? "(not set)",
  fileName: (visit) => visit.about?.fileName ?? "(not set)",
  searchTerm: (visit) => visit.about?.searchTerm ?? "(not set)",
  percentScrolled: (visit) => visit.about?.percentScrolled ?? "(not set)",
  videoTitle: (visit) => visit.about?.videoTitle ?? "(not set)",
};

/** The figures a log line carries, in the order asked before the second round. */
const BASE_METRICS = ["sessions", "engagedSessions", "userEngagementDuration", "screenPageViews", "ecommercePurchases", "purchaseRevenue"];

/** Someone on the website in the last 30 minutes, for Google's live figures (§18.6.7). */
export type LivePerson = { minutesAgo: number; city: string; page: string; device: string; views: number; country?: string; events?: Record<string, number> };

export type Google = {
  visits: Visit[];
  live?: LivePerson[];
  reportStatus?: number;
  /** Google refusing the next `times` reports whose ask contains `when`, as it words a used-up allowance. */
  refusing?: { when: string; times: number; status: number; message: string };
  /**
   * Google's allowances counted, each clock hour, as the real one counts them
   * (ga-stored-figures-plan.md §2c): an ask of age, gender or interests past
   * `thresholdedPerHour` is refused, and every answer says what is left
   * (`propertyQuota`). Left out, nothing is counted or said.
   */
  allowance?: { thresholdedPerHour: number; tokensPerAsk: number };
  /** Each hour's asks of age, gender or interests and tokens, and the asks refused for the allowance. */
  spent: Map<number, { thresholded: number; tokens: number }>;
  refused: number;
  /** Google refusing a funnel step held to its own addresses (`funnelFieldFilter`), as its alpha may (conversion-addresses-plan.md). */
  refuseFunnelFields?: boolean;
  calls: { url: string; body: string; at: number }[];
};

const HOUR_MS = 60 * 60 * 1000;

type Filter = { filter?: { fieldName: string; inListFilter?: { values: string[] }; stringFilter?: { value: string } }; andGroup?: { expressions: Filter[] }; orGroup?: { expressions: Filter[] }; notExpression?: Filter };

/** The event names a filter keeps (`eventName` in a list), or null when it names none. */
function eventNamesIn(filter: Filter | undefined): string[] | null {
  if (!filter) return null;
  if (filter.andGroup) return filter.andGroup.expressions.map(eventNamesIn).find((names) => names !== null) ?? null;
  return filter.filter?.fieldName === "eventName" ? filter.filter.inListFilter?.values ?? [filter.filter.stringFilter?.value ?? ""] : null;
}

/** A filter's own words, lowered once for each filter rather than again for each line of the log. */
const LOWERED = new WeakMap<object, Set<string>>();
function wordsOf(field: NonNullable<Filter["filter"]>): Set<string> {
  let words = LOWERED.get(field);
  if (!words) {
    words = new Set((field.inListFilter ? field.inListFilter.values : [field.stringFilter?.value ?? ""]).map((entry) => entry.toLowerCase()));
    LOWERED.set(field, words);
  }
  return words;
}

function passes(visit: Visit, filter: Filter | undefined, eventName?: string): boolean {
  if (!filter) return true;
  if (filter.andGroup) return filter.andGroup.expressions.every((one) => passes(visit, one, eventName));
  // Landing pages' visits that saw another page (Funnel's Left).
  if (filter.orGroup) return filter.orGroup.expressions.some((one) => passes(visit, one, eventName));
  if (filter.notExpression) return !passes(visit, filter.notExpression, eventName);
  const field = filter.filter!;
  const value = field.fieldName === "eventName" ? eventName ?? "" : FIELD[field.fieldName](visit);
  return wordsOf(field).has(value.toLowerCase());
}

/** A line opened from one of the website's pages other than the one its visit started on. */
function furtherOn(visit: Visit): boolean {
  const bare = (path: string) => path.replace(/\/+$/, "");
  const from = visit.referrer?.match(/^https?:\/\/([^/]+)(\/[^?#]*)?/);
  return Boolean(from && from[1] === (visit.host ?? "www.acme-shop.test") && bare(from[2] ?? "/") !== bare(visit.landing));
}

/**
 * The log's lines between two days, in the log's own order, so each row of an answer comes where it always came. An ask
 * for one month no longer reads two years of lines to find them (a collection asks hundreds of times). A log a test adds
 * to is read afresh, as its length has changed.
 */
const BY_DAY = new WeakMap<Visit[], { length: number; lines: Array<{ day: string; at: number; visit: Visit }> }>();
function linesBetween(visits: Visit[], from: string, to: string): Visit[] {
  let held = BY_DAY.get(visits);
  if (!held || held.length !== visits.length) {
    const lines = visits.map((visit, at) => ({ day: visit.date, at, visit })).sort((left, right) => (left.day < right.day ? -1 : left.day > right.day ? 1 : left.at - right.at));
    held = { length: visits.length, lines };
    BY_DAY.set(visits, held);
  }
  const firstFrom = (day: string) => {
    let low = 0;
    let high = held!.lines.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (held!.lines[middle].day < day) low = middle + 1;
      else high = middle;
    }
    return low;
  };
  const start = firstFrom(from);
  // The first line after `to`: every day's text sorts below the same day with anything after it.
  const end = firstFrom(`${to}~`);
  return held.lines.slice(start, end).sort((left, right) => left.at - right.at).map((line) => line.visit);
}

export function fakeGoogle(visits: Visit[]): Google {
  const google: Google = { visits, calls: [], spent: new Map(), refused: 0 };
  // What is left of each allowance this hour and today, as Google's `propertyQuota` says it.
  const quotaNow = () => {
    const hour = Math.floor(Date.now() / HOUR_MS);
    const spent = google.spent.get(hour) ?? { thresholded: 0, tokens: 0 };
    const today = [...google.spent.entries()].filter(([at]) => Math.floor(at / 24) === Math.floor(hour / 24)).reduce((sum, [, one]) => sum + one.tokens, 0);
    const status = (consumed: number, allowance: number) => ({ consumed, remaining: Math.max(0, allowance - consumed) });
    return {
      potentiallyThresholdedRequestsPerHour: status(spent.thresholded, google.allowance!.thresholdedPerHour),
      tokensPerProjectPerHour: status(spent.tokens, 14_000),
      tokensPerHour: status(spent.tokens, 40_000),
      tokensPerDay: status(today, 200_000),
    };
  };
  const reportAnswer = (json: Record<string, unknown>) => Response.json({ ...json, ...(google.allowance ? { propertyQuota: quotaNow() } : {}) });
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = typeof init?.body === "string" ? init.body : "";
    google.calls.push({ url, body, at: Date.now() });
    if (url === "https://oauth2.googleapis.com/token") return Response.json({ access_token: "ya29.renewed", expires_in: 3599 });
    if (url === `https://analyticsdata.googleapis.com/v1beta/${PROPERTY}:runReport`) {
      if (google.reportStatus) return new Response("refused", { status: google.reportStatus });
      if (google.refusing && google.refusing.times > 0 && body.includes(google.refusing.when)) {
        google.refusing.times -= 1;
        return Response.json({ error: { code: google.refusing.status, message: google.refusing.message, status: "RESOURCE_EXHAUSTED" } }, { status: google.refusing.status });
      }
      if (google.allowance) {
        const hour = Math.floor(Date.now() / HOUR_MS);
        const spent = google.spent.get(hour) ?? { thresholded: 0, tokens: 0 };
        const thresholded = /userAgeBracket|userGender|brandingInterest/.test(body);
        if (thresholded && spent.thresholded >= google.allowance.thresholdedPerHour) {
          google.refused += 1;
          const message = "Exhausted potentially thresholded requests quota. This quota will refresh in under an hour.";
          return Response.json({ error: { code: 429, message, status: "RESOURCE_EXHAUSTED" } }, { status: 429 });
        }
        google.spent.set(hour, { thresholded: spent.thresholded + (thresholded ? 1 : 0), tokens: spent.tokens + google.allowance.tokensPerAsk });
      }
      const ask = JSON.parse(body) as {
        dateRanges: { startDate: string; endDate: string }[];
        dimensions: { name: string }[];
        metrics: { name: string }[];
        dimensionFilter?: Filter;
        offset: number;
      };
      if (ask.offset > 0) return reportAnswer({ rows: [], rowCount: 0 });
      const { startDate, endDate } = ask.dateRanges[0];
      const names = ask.dimensions.map((dimension) => dimension.name);
      const metrics = ask.metrics.map((metric) => metric.name);
      // A product list (§18.6.6): each product of each line, by its own name and category, never mixed with visits.
      if (metrics.includes("itemsViewed")) {
        const items = new Map<string, { keys: string[]; values: number[] }>();
        for (const visit of linesBetween(google.visits, startDate, endDate)) {
          if (!passes(visit, ask.dimensionFilter)) continue;
          for (const item of visit.items ?? []) {
            const keys = ask.dimensions.map(({ name }) => (name === "itemName" ? item.name : name === "itemCategory" ? item.category : FIELD[name](visit)));
            const sum = items.get(keys.join("|")) ?? { keys, values: [0, 0, 0, 0] };
            [item.viewed, item.added, item.bought, item.revenue].forEach((value, at) => (sum.values[at] += value));
            items.set(keys.join("|"), sum);
          }
        }
        const rows = [...items.values()].map((sum) => ({ dimensionValues: sum.keys.map((value) => ({ value })), metricValues: sum.values.map((value) => ({ value: String(value) })) }));
        return reportAnswer({ rows, rowCount: rows.length, metadata: {} });
      }
      // Every event, as Events asks (§18.6.5): times, people and visits — a line's page views and visit starts among them.
      const everyEvent = metrics.includes("eventCount");
      const byEvent = names.includes("eventName") || everyEvent;
      // Visits with any of the events named, not split by event (ga-conversions-visitors-plan.md CV8): each line's visits
      // that made one, once each however many they made — at most the line's visits.
      const withAny = !byEvent ? eventNamesIn(ask.dimensionFilter) : null;
      const sums = new Map<string, { keys: string[]; values: number[] }>();
      for (const visit of linesBetween(google.visits, startDate, endDate)) {
        const happened: Array<[string, number]> = everyEvent
          ? [["page_view", visit.views], ["session_start", visit.sessions], ...Object.entries(visit.events ?? {}).map(([eventName, [count]]) => [eventName, count] as [string, number])]
          : [];
        const lines: Array<{ eventName?: string; values: number[] }> = everyEvent
          ? happened.filter(([, count]) => count > 0).map(([eventName, count]) => ({
            eventName,
            // A visit's own events are its key events: Google counts them again as `keyEvents` (the history's events a month), and
            // gives the value sent with them (`eventValue`), as every list's counted events are asked (conversions-back-in-time-plan.md BT1).
            values: metrics.map((metric) => (metric === "eventCount" ? count : metric === "totalUsers" ? Math.ceil(count / 2) : metric === "sessions" ? Math.min(count, visit.sessions)
              : metric === "keyEvents" && eventName in (visit.events ?? {}) ? count
                : metric === "eventValue" ? visit.events?.[eventName]?.[1] ?? 0 : 0)),
          }))
          : byEvent
            ? Object.entries(visit.events ?? {}).map(([eventName, [count, value]]) => ({ eventName, values: [count, value] }))
            // Page views alone, for the visits that saw another page: every line with a view, but not one opened from a page past
            // the landing page, as that is the same visit going further.
            : withAny?.join() === "page_view"
              ? (visit.views > 0 && !furtherOn(visit) ? [{ eventName: "page_view", values: [visit.sessions, 0, 0, 0, 0, 0] }] : [])
            : withAny
              ? (() => {
                const named = Object.entries(visit.events ?? {}).filter(([eventName, [count]]) => count > 0 && withAny.includes(eventName));
                const made = Math.min(visit.sessions, named.reduce((sum, [, [count]]) => sum + count, 0));
                return made > 0 ? [{ eventName: named[0][0], values: [made, 0, 0, 0, 0, 0] }] : [];
              })()
              : [{ values: [visit.sessions, visit.engaged, visit.seconds, visit.views, visit.purchases ?? 0, visit.revenue ?? 0] }];
        for (const line of lines) {
          if (!passes(visit, ask.dimensionFilter, line.eventName)) continue;
          const keys = names.map((name) => (name === "eventName" ? line.eventName! : FIELD[name](visit)));
          const sum = sums.get(keys.join("|")) ?? { keys, values: line.values.map(() => 0) };
          line.values.forEach((value, index) => (sum.values[index] += value));
          sums.set(keys.join("|"), sum);
        }
      }
      // People, as Google counts them, from each row's own visits taken whole: a group of rows has fewer people than its
      // rows' people added up, so a test can tell a whole ask from one added up (google-analytics-plan.md §18.6.2).
      const metricOf = (name: string, values: number[]): number => {
        const [sessions] = values;
        if (name === "totalUsers") return Math.ceil(Math.sqrt(sessions) * 10);
        if (name === "newUsers") return Math.floor(Math.sqrt(sessions) * 7);
        if (name === "averageSessionDuration") return sessions > 0 ? 75 : 0;
        return values[BASE_METRICS.indexOf(name)] ?? 0;
      };
      const rows = [...sums.values()].map((sum) => ({
        dimensionValues: sum.keys.map((value) => ({ value })),
        metricValues: (byEvent ? sum.values : ask.metrics.map((metric) => metricOf(metric.name, sum.values))).map((value) => ({ value: String(value) })),
      }));
      return reportAnswer({ rows, rowCount: rows.length, metadata: {} });
    }
    // Google's live figures (§18.6.7): each person counted once, their views and events added up.
    if (url === `https://analyticsdata.googleapis.com/v1beta/${PROPERTY}:runRealtimeReport`) {
      const ask = JSON.parse(body) as { dimensions: { name: string }[]; metrics: { name: string }[]; dimensionFilter?: Filter; minuteRanges?: { startMinutesAgo: number; endMinutesAgo: number }[] };
      const range = ask.minuteRanges?.[0] ?? { startMinutesAgo: 29, endMinutesAgo: 0 };
      const field = (person: LivePerson, name: string, eventName?: string) => (
        name === "minutesAgo" ? String(person.minutesAgo).padStart(2, "0") : name === "city" ? person.city : name === "unifiedScreenName" ? person.page
          : name === "deviceCategory" ? person.device : name === "countryId" ? person.country ?? "GB" : name === "eventName" ? eventName ?? "" : "");
      const keep = (person: LivePerson, filter: Filter | undefined, eventName?: string): boolean => {
        if (!filter) return true;
        if (filter.andGroup) return filter.andGroup.expressions.every((one) => keep(person, one, eventName));
        const value = field(person, filter.filter!.fieldName, eventName).toLowerCase();
        return filter.filter!.inListFilter ? filter.filter!.inListFilter.values.map((one) => one.toLowerCase()).includes(value) : value === (filter.filter!.stringFilter?.value ?? "").toLowerCase();
      };
      const names = ask.dimensions.map(({ name }) => name);
      // As the real one does (2026-11-06): live figures won't split people by event, and the whole ask is refused.
      if (names.includes("eventName") && ask.metrics.some(({ name }) => name === "activeUsers")) {
        return Response.json({ error: { code: 400, message: "Field activeUsers and eventName are incompatible.", status: "INVALID_ARGUMENT" } }, { status: 400 });
      }
      const byEvent = names.includes("eventName") || ask.metrics.some(({ name }) => name === "eventCount");
      const sums = new Map<string, { keys: string[]; values: number[] }>();
      for (const person of google.live ?? []) {
        if (person.minutesAgo > range.startMinutesAgo || person.minutesAgo < range.endMinutesAgo) continue;
        const lines = byEvent ? Object.entries(person.events ?? {}).map(([eventName, count]) => ({ eventName, count })) : [{ eventName: undefined, count: 0 }];
        for (const line of lines) {
          if (!keep(person, ask.dimensionFilter, line.eventName)) continue;
          const keys = names.map((name) => field(person, name, line.eventName));
          const sum = sums.get(keys.join("|")) ?? { keys, values: ask.metrics.map(() => 0) };
          ask.metrics.forEach(({ name }, at) => (sum.values[at] += name === "activeUsers" ? 1 : name === "screenPageViews" ? person.views : name === "eventCount" ? line.count : 0));
          sums.set(keys.join("|"), sum);
        }
      }
      const rows = [...sums.values()].map((sum) => ({ dimensionValues: sum.keys.map((value) => ({ value })), metricValues: sum.values.map((value) => ({ value: String(value) })) }));
      return Response.json({ rows, rowCount: rows.length });
    }
    // Google's funnel report (§18.6.5): the people of each line with the first event, and of those lines the ones with a later one too.
    if (url === `https://analyticsdata.googleapis.com/v1alpha/${PROPERTY}:runFunnelReport`) {
      if (google.refuseFunnelFields && body.includes("funnelFieldFilter")) {
        return Response.json({ error: { code: 400, message: "Field hostName is not a valid funnel step filter.", status: "INVALID_ARGUMENT" } }, { status: 400 });
      }
      type Expression = {
        funnelEventFilter?: { eventName: string };
        funnelFieldFilter?: { fieldName: string; inListFilter: { values: string[] } };
        orGroup?: { expressions: Expression[] };
        andGroup?: { expressions: Expression[] };
      };
      type Step = { filterExpression: Expression };
      const ask = JSON.parse(body) as { dateRanges: { startDate: string; endDate: string }[]; funnel: { steps: Step[] }; dimensionFilter?: Filter };
      const { startDate, endDate } = ask.dateRanges[0];
      // A step's events, and the addresses it holds to when it names any (conversion-addresses-plan.md).
      const namesOf = (expression: Expression): string[] => expression.funnelEventFilter
        ? [expression.funnelEventFilter.eventName]
        : [...(expression.orGroup?.expressions ?? []), ...(expression.andGroup?.expressions ?? [])].flatMap(namesOf);
      const hostsOf = (expression: Expression): string[] | null => expression.funnelFieldFilter?.fieldName === "hostName"
        ? expression.funnelFieldFilter.inListFilter.values
        : (expression.andGroup?.expressions ?? []).map(hostsOf).find((hosts) => hosts !== null) ?? null;
      const [first, then] = ask.funnel.steps.map((step) => namesOf(step.filterExpression));
      const [firstHosts, thenHosts] = ask.funnel.steps.map((step) => hostsOf(step.filterExpression));
      const on = (visit: Visit, hosts: string[] | null) => !hosts || hosts.includes(FIELD.hostName(visit));
      let did = 0;
      let after = 0;
      for (const visit of google.visits) {
        if (visit.date < startDate || visit.date > endDate || !passes(visit, ask.dimensionFilter)) continue;
        // A conversion on another address after the first event (conversion-addresses-plan.md): the visit's own sale.
        if (!on(visit, firstHosts)) {
          if (on(visit, thenHosts) && then.some((name) => (visit.events?.[name]?.[0] ?? 0) > 0)) after += 1;
          continue;
        }
        // Every visit starts one, and its views are page views: as the events list counts them.
        const own = (name: string) => (name === "session_start" ? visit.sessions : name === "page_view" ? visit.views : visit.events?.[name]?.[0] ?? 0);
        const count = first.reduce((sum, name) => sum + own(name), 0);
        if (count === 0) continue;
        did += Math.ceil(count / 2);
        if (then.some((name) => (visit.events?.[name]?.[0] ?? 0) > 0)) after += Math.ceil(count / 2);
      }
      const row = (step: string, people: number) => ({ dimensionValues: [{ value: step }], metricValues: [{ value: String(people) }] });
      return Response.json({ funnelTable: { rows: [row("1. did", did), row("2. then", after)] } });
    }
    throw new Error(`Unexpected fetch in test: ${url}`);
  }));
  return google;
}

/** A plain day on the website: two devices, two channels, a lead from organic search. */
export function dayOf(date: string, scale = 1): Visit[] {
  return [
    {
      date, device: "mobile", channel: "Organic Search", source: "google", landing: "/", page: "/",
      sessions: 10 * scale, engaged: 6 * scale, seconds: 300 * scale, views: 20 * scale, events: { generate_lead: [1 * scale, 0] },
    },
    {
      date, device: "desktop", channel: "Referral", source: "perplexity.ai", landing: "/ai-agency/", page: "/ai-agency/",
      sessions: 4 * scale, engaged: 3 * scale, seconds: 200 * scale, views: 9 * scale, events: { click_tel: [1 * scale, 0] },
    },
    {
      date, device: "desktop", channel: "Direct", source: "(direct)", landing: "/contact/?utm=x", page: "/contact/",
      sessions: 2 * scale, engaged: 2 * scale, seconds: 90 * scale, views: 3 * scale,
    },
    // Another address in the property: never read.
    {
      date, device: "desktop", channel: "Direct", source: "(direct)", landing: "/", page: "/", host: "staging.acme-shop.test",
      sessions: 50, engaged: 50, seconds: 50, views: 50,
    },
  ];
}

export function history(days: number, newest = NEWEST): Visit[] {
  const out: Visit[] = [];
  for (let at = 0; at < days; at += 1) out.push(...dayOf(shiftDay(newest, -at)));
  return out;
}

