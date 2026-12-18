import { cleanup, fireEvent, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useScreenDay } from "@/src/test/realTime";
import { useAction, useMutation, useQuery } from "convex/react";

import { answerQueries } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import { CHANNEL, ROW, STATUS, list } from "@/src/test/googleAnalyticsFixtures";
import { channelPageSees } from "@/convex/utils/sees/analyticsChannel";
import AnalyticsChannelPage from "./[siteId]/channels/channel/page";
import { findSaid, openHakkenSees } from "@/src/test/openHakkenSees";

/**
 * A channel's own page holds to the looks Anthony approved on 2026-10-13
 * (docs/plans/active/ga-channel-pages-plan.md; the boards in
 * docs/plans/assets/ga-channel-pages/): its figures, the channel a day, where
 * it lands, the pages behind the change and its table in each view; AI
 * assistants with their own parts. Each, rendered with sample figures in
 * English, reads as the outline saved in
 * docs/plans/assets/ga-channel-pages/look/. Channels itself has a new look:
 * `channelsPage.test.tsx`.
 */

const nav = vi.hoisted(() => ({ pathname: "/app/analytics/site_1", search: "" }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

const PLAN = "ga-channel-pages";

const DAYS = Array.from({ length: 30 }, (_, at) => `2026-09-${String(at + 1).padStart(2, "0")}`);

const KINDS = [
  { kind: "SERVICE", name: null, pages: 19, visits: 69, visitsBefore: 83, conversions: 0, conversionsBefore: 2 },
  { kind: "ARTICLE", name: null, pages: 15, visits: 53, visitsBefore: 29, conversions: 0, conversionsBefore: 0 },
  { kind: "NO_PAGE", name: null, pages: 1, visits: 32, visitsBefore: 15, conversions: 0, conversionsBefore: 0 },
];

function channelTop(channel: string) {
  return {
    state: "READY" as const, from: "2026-09-13", to: "2026-10-12",
    figures: {
      visits: 192, visitsBefore: 150, engaged: 146, seconds: 9_600, people: 138, newPeople: 128, conversions: 0, conversionsBefore: 3,
      value: 0, valueBefore: 60_000, started: 0, startedBefore: 4, siteVisits: 248, siteEngaged: 190, siteSeconds: 11_600, siteConversions: 3, elsewhere: 0,
    },
    kinds: KINDS,
    movers: [
      { key: "~1", address: "https://www.acme-shop.test/blog/a/", visits: 17, visitsBefore: 9 },
      { key: "~0", address: "https://www.acme-shop.test/ai-agency/", visits: 33, visitsBefore: 49 },
    ],
    assistants: channel === "AI assistants"
      ? [{ name: "ChatGPT", visits: 221, visitsBefore: 114, conversions: 14, filed: [{ channel: "Referral", visits: 120 }, { channel: "AI Assistant", visits: 41 }] }]
      : [],
    everyDevice: false,
    everyAssistant: true,
    seen: channelPageSees({
      channel,
      figures: { visits: 192, visitsBefore: 150, engaged: 146, people: 138, newPeople: 128, conversions: 0, conversionsBefore: 3, started: 0 },
      kinds: KINDS,
      pages: [{ key: "/ai-agency/", visits: 33, visitsBefore: 49, conversions: 0, conversionsBefore: 2 }],
      noPage: { visits: 32, engaged: 1 },
      uncounted: [],
      copies: [],
      ai: null,
      spans: null,
    }),
  };
}

const DAY = (day: string) => ({ day, visits: 6, engaged: 5, seconds: 300, conversions: 0, events: [1, 0], sources: [5, 1] });
const CHANNEL_DAYS = {
  live: false, liveBefore: false, from: "2026-09-01", to: "2026-09-30",
  events: [{ eventName: "form_submit", counted: false }, { eventName: "generate_lead", counted: true }],
  sources: ["google", "bing"], rest: false,
  now: DAYS.map(DAY), before: DAYS.map(DAY),
};

const EVENTS = {
  rows: [
    { eventName: "form_submit", counted: false, count: 6, countBefore: 3, value: 0, landed: [{ address: "https://www.acme-shop.test/ai-agency/", count: 2 }], landedMore: 2 },
    { eventName: "generate_lead", counted: true, count: 0, countBefore: 3, value: 0, landed: [], landedMore: 0 },
  ],
};

function answer(queries: Record<string, unknown>) {
  vi.mocked(useQuery).mockImplementation(answerQueries(queries));
  vi.mocked(useMutation).mockImplementation((() => vi.fn()) as never);
  vi.mocked(useAction).mockImplementation((() => vi.fn(() => new Promise(() => undefined))) as never);
}

function channelPage(channel: string, rows: unknown[], filed?: Array<{ channel: string; visits: number }>) {
  const top = channelTop(channel);
  answer({
    "googleAnalyticsConnect:googleAnalyticsStatus": STATUS,
    "googleAnalyticsChannelReads:analyticsChannelTop": filed ? { ...top, assistants: top.assistants.map((one) => ({ ...one, filed })) } : top,
    "googleAnalyticsChannelReads:analyticsChannelDays": CHANNEL_DAYS,
    "googleAnalyticsChannelReads:analyticsChannelEvents": EVENTS,
    "googleAnalyticsReads:analyticsListPage": list(rows),
    "pageKinds:pageKindChoices": null,
  });
}

beforeEach(() => {
  // A fixed day, the one after the fixtures' newest: the screens' calendar periods count from today (AGENTS.md, "A test whose rows carry fixed days runs on a fixed day").
  useScreenDay("2026-10-09");
  vi.mocked(useQuery).mockReset();
  vi.mocked(useMutation).mockReset();
  vi.mocked(useAction).mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("a channel's own page: the approved looks", () => {
  it("a channel's own page, on its landing pages", async () => {
    nav.pathname = "/app/analytics/site_1/channels/channel";
    nav.search = "key=Organic+Search";
    channelPage("Organic Search", [{ ...ROW, kind: "SERVICE" }]);
    const { container } = render(<AnalyticsChannelPage />);
    await openHakkenSees();
    await findSaid(/Organic Search brought 192 visits, up from 150, but no conversions, down from 3\./);
    await screen.findByText("Started");
    await expectApprovedLook(container, PLAN, "Organic", "Google Analytics → a channel's page, its landing pages");
  });

  it("a channel's own page, on its classifications", async () => {
    nav.pathname = "/app/analytics/site_1/channels/channel";
    nav.search = "key=Organic+Search&view=groups";
    channelPage("Organic Search", [{ ...ROW, key: "SERVICE", label: "SERVICE", members: 19 }]);
    const { container } = render(<AnalyticsChannelPage />);
    await screen.findByText("19 pages");
    await expectApprovedLook(container, PLAN, "OrganicGroups", "Google Analytics → a channel's page, its classifications");
  });

  it("a channel's own page, on every key event", async () => {
    nav.pathname = "/app/analytics/site_1/channels/channel";
    nav.search = "key=Organic+Search&view=events";
    channelPage("Organic Search", []);
    const { container } = render(<AnalyticsChannelPage />);
    await screen.findByText("+2 more");
    await expectApprovedLook(container, PLAN, "OrganicConversions", "Google Analytics → a channel's page, its key events");
  });

  it("a channel's own page, on its sources", async () => {
    nav.pathname = "/app/analytics/site_1/channels/channel";
    nav.search = "key=Organic+Search&view=sources";
    channelPage("Organic Search", [{ ...CHANNEL, key: "google", label: "google" }]);
    const { container } = render(<AnalyticsChannelPage />);
    await screen.findByText("google");
    await expectApprovedLook(container, PLAN, "OrganicSources", "Google Analytics → a channel's page, its sources");
  });

  it("AI assistants, with their own parts", async () => {
    nav.pathname = "/app/analytics/site_1/channels/channel";
    nav.search = "key=AI+assistants";
    channelPage("AI assistants", [{ ...CHANNEL, key: "ChatGPT", label: "ChatGPT", elsewhere: 180 }]);
    const { container } = render(<AnalyticsChannelPage />);
    await screen.findAllByText("Filed elsewhere");
    await expectApprovedLook(container, PLAN, "AiAssistants", "Google Analytics → AI assistants");
  });

  it("AI assistants' Filed as menu offers every channel Google filed them under in these dates", async () => {
    nav.pathname = "/app/analytics/site_1/channels/channel";
    nav.search = "key=AI+assistants";
    channelPage("AI assistants", [{ ...CHANNEL, key: "ChatGPT", label: "ChatGPT", elsewhere: 180 }], [{ channel: "Organic Search", visits: 1 }, { channel: "Referral", visits: 4 }]);
    render(<AnalyticsChannelPage />);
    fireEvent.click(await screen.findByRole("button", { name: /Filed as/ }));
    expect(within(screen.getByRole("group", { name: "Filed as" })).getAllByRole("checkbox").map((box) => (box as HTMLInputElement).labels?.[0]?.textContent)).toEqual(["AI Assistant", "Organic Search", "Referral"]);
  });
});
