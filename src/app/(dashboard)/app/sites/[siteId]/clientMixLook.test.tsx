import { act, cleanup, fireEvent, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMutation, useQuery } from "convex/react";

import { useScreenDay } from "@/src/test/realTime";
import { answerQueries, convexPath } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import { AccessLevelProvider } from "@/src/ui/components/screens/AccessLevel";
import { TrackingInSettingsContext } from "../../_components/trackingPaths";
import TrackedSearchesPage from "./keywords/tracked/page";
import AddTrackedSearchPage from "./keywords/tracked/add/page";
import TrackedWebsitesPage from "./competitors/page";
import TrackWebsitePage from "./competitors/track/page";
import MoveTrackedWebsitePage from "./competitors/move/page";

/**
 * Visibility's half of the mix Anthony picked on 5 December 2026 ("ok this is ghood i liek the mix"; docs/plans/active/
 * clients-mix-build-plan-2026-12-05.md, boards in docs/plans/assets/clients-add-websites/): Tracked keywords with its
 * pause, play and stop, Add a keyword, and Tracked websites' Track a website, move and stop. Each is rendered with
 * sample figures in English and read as the outline saved beside its board. Someone who can only read sees none of the
 * buttons, and a tracked website's page has nothing to change.
 */

const nav = vi.hoisted(() => ({ pathname: "/app/sites/site_1/keywords/tracked", search: "", push: vi.fn() }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: vi.fn(), push: nav.push, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));
vi.mock("@/src/ui/components/layout/Header", () => ({ default: () => null }));

const PLAN = "clients-add-websites";
const hold = (siteId: string, host: string, relationship: "OWNED" | "TRACKED", ofHost: string | null = null) => ({ siteId, host, relationship, ofHost, ofSiteId: null, iconUrl: null });

/** More Handles, with one competitor it tracks and a second website of its own. */
const SITE = {
  ...hold("site_1", "morehandles.co.uk", "OWNED"),
  websiteId: "w_you",
  placeLabel: "United Kingdom",
  holds: [hold("site_1", "morehandles.co.uk", "OWNED"), hold("site_rival", "handlestore.co.uk", "TRACKED", "morehandles.co.uk"), hold("site_2", "doorhandles.co.uk", "OWNED")],
  rivals: [hold("site_rival", "handlestore.co.uk", "TRACKED", "morehandles.co.uk")],
  checkDays: ["2026-11-15"],
  counts: {},
};

type Verdict = "NOT_CHECKED" | "TOP_THREE" | "PAGE_ONE" | "SLIPPING" | "RANKING" | "NOT_FOUND" | "NEVER_RANKED";
const search = (keyword: string, verdict: Verdict, lastPosition: number | null, previousPosition: number | null, bestPosition: number | null, isActive = true) => ({
  keyword, isActive, fromFanOut: false, verdict, lastPosition, previousPosition, bestPosition,
  firstCheckedDay: verdict === "NOT_CHECKED" ? null : "2026-10-15", lastCheckedDay: verdict === "NOT_CHECKED" ? null : "2026-11-15",
});
/** Four searches checked and one paused: one in the top three, one on page one, one that fell, one never placed. */
const SEARCHES = [
  search("matt black door handles", "TOP_THREE", 2, 3, 1),
  search("kitchen cupboard handles", "PAGE_ONE", 7, 8, 6),
  search("brass lever handles", "SLIPPING", 18, 9, 9),
  search("georgian door knobs", "NEVER_RANKED", null, null, null),
  search("cabinet pulls uk", "RANKING", 24, 25, 20, false),
];
const SEARCH_ROOM = { own: true, tracked: 5, limit: 1000, place: "United Kingdom", placeThe: true, listHost: null };
const WEBSITE_ROOM = {
  own: { siteId: "site_1", host: "morehandles.co.uk" },
  tracked: 1,
  limit: 100,
  owned: [{ siteId: "site_1", host: "morehandles.co.uk" }, { siteId: "site_2", host: "doorhandles.co.uk" }],
};

const figures = (websiteId: string, host: string, isYou = false) => ({
  websiteId, host, isYou, day: "2026-11-15", keywords: 1200, top3: 50, estimatedTraffic: 9905, backlinks: 400, referringDomains: 120, domainRank: 30,
});
const COMPARISON = {
  "siteCharts:siteAndRivals": [figures("w_you", "morehandles.co.uk", true), figures("w_rival", "handlestore.co.uk")],
  "siteCompetitors:listRivals": [],
  "siteCharts:siteSeries": [],
  "siteRivalMoves:rivalMoves": [{ siteId: "site_rival", host: "handlestore.co.uk", newSearches: 9, climbed: 4, fell: 2, biggestNew: null, visits: 500, visitsBefore: 650, checked: true, lastCheck: "2026-11-15" }],
};

const calls = vi.hoisted(() => ({ add: vi.fn(), pause: vi.fn(), stop: vi.fn(), track: vi.fn(), stopTracking: vi.fn(), move: vi.fn() }));

function answer(queries: Record<string, unknown>) {
  vi.mocked(useQuery).mockImplementation(answerQueries({ "sites:getMySite": SITE, ...queries }));
  vi.mocked(useMutation).mockImplementation(((reference: unknown) => {
    const name = convexPath(reference);
    if (name.endsWith("addMySearch")) return calls.add;
    if (name.endsWith("pauseMySearch")) return calls.pause;
    if (name.endsWith("stopMySearch")) return calls.stop;
    if (name.endsWith("trackMyWebsite")) return calls.track;
    if (name.endsWith("stopTrackingMine")) return calls.stopTracking;
    if (name.endsWith("moveMyTracked")) return calls.move;
    return vi.fn();
  }) as never);
}

/** A page as someone with that role sees it, on the client's own screens. */
const as = (role: string, page: React.ReactNode) => <AccessLevelProvider role={role} policy="app">{page}</AccessLevelProvider>;

beforeEach(() => {
  useScreenDay("2026-12-05");
  vi.mocked(useQuery).mockReset();
  vi.mocked(useMutation).mockReset();
  nav.search = "";
  nav.push.mockReset();
  window.localStorage.clear();
  for (const call of Object.values(calls)) call.mockReset().mockResolvedValue(null);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Tracked keywords, as picked on 5 December 2026", () => {
  const open = (role = "USER", room: unknown = SEARCH_ROOM, site: unknown = SITE) => {
    nav.pathname = "/app/sites/site_1/keywords/tracked";
    answer({ "siteGoogle:listSearches": SEARCHES, "siteTracking:trackedSearchRoom": room, "sites:getMySite": site });
    return render(as(role, <TrackedSearchesPage />));
  };

  it("its look", async () => {
    const { container } = open();
    await screen.findByText("matt black door handles");
    await expectApprovedLook(container, PLAN, "MixSearches", "Visibility → Tracked keywords");
  });

  it("opens on the best place first, each with how it stands", async () => {
    open();
    await screen.findByText("matt black door handles");
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent("matt black door handles2Top 3");
    expect(rows[1]).toHaveTextContent("kitchen cupboard handles7Page one");
    expect(screen.getByText("brass lever handles").closest("tr")).toHaveTextContent("Dropping");
    expect(screen.getByText("georgian door knobs").closest("tr")).toHaveTextContent("Not in the top 100");
    expect(screen.getByText("cabinet pulls uk").closest("tr")).toHaveTextContent("Paused");
    expect(screen.getByText("Checked on Google from the United Kingdom. You can track up to 1,000 keywords.")).toBeInTheDocument();
  });

  it("opens Add a keyword", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Add a keyword" }));
    expect(nav.push).toHaveBeenLastCalledWith("/app/sites/site_1/keywords/tracked/add");
  });

  it("pauses a search, and checks a paused one again", async () => {
    open();
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Pause “matt black door handles”" }));
    });
    expect(calls.pause).toHaveBeenLastCalledWith({ siteId: "site_1", search: "matt black door handles", paused: true });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Start checking “cabinet pulls uk” again" }));
    });
    expect(calls.pause).toHaveBeenLastCalledWith({ siteId: "site_1", search: "cabinet pulls uk", paused: false });
  });

  it("asks yes or no before it stops checking a search", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Stop checking “brass lever handles”" }));
    const dialog = await screen.findByRole("dialog");
    expect(calls.stop).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Stop checking" }));
    });
    expect(calls.stop).toHaveBeenCalledWith({ siteId: "site_1", search: "brass lever handles" });
  });

  it("shows no buttons to someone who can only read", async () => {
    open("READ_ONLY");
    await screen.findByText("matt black door handles");
    expect(screen.queryByRole("button", { name: "Add a keyword" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Pause|Stop checking/ })).toBeNull();
  });

  it("shows no buttons on a tracked website's page, whose searches are its owner's", async () => {
    open("USER", { ...SEARCH_ROOM, own: false, listHost: "morehandles.co.uk" }, { ...SITE, host: "handlestore.co.uk" });
    await screen.findByText("matt black door handles");
    expect(screen.queryByRole("button", { name: "Add a keyword" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Pause|Stop checking/ })).toBeNull();
    // Nothing is added on a tracked website's page, and its own limit isn't the one that counts, so no limit is said.
    expect(screen.getByText("Checked on Google from the United Kingdom. These are the keywords you track for morehandles.co.uk.")).toBeTruthy();
    expect(screen.getByText("The keywords checked on Google every month, so you can see where handlestore.co.uk ranks.")).toBeTruthy();
  });
});

describe("Add a keyword, as picked on 5 December 2026", () => {
  const open = (room: unknown = SEARCH_ROOM) => {
    nav.pathname = "/app/sites/site_1/keywords/tracked/add";
    answer({ "siteTracking:trackedSearchRoom": room });
    return render(as("USER", <AddTrackedSearchPage />));
  };

  it("its look", async () => {
    const { container } = open();
    await screen.findByText("You're tracking 5 keywords. You can track up to 1,000.");
    await expectApprovedLook(container, PLAN, "MixSearchAdd", "Visibility → Tracked keywords → Add a keyword");
  });

  it("adds the search typed, then goes back to the list", async () => {
    open();
    fireEvent.change(await screen.findByPlaceholderText("web design agency london"), { target: { value: "  satin nickel handles " } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add the keyword" }));
    });
    expect(calls.add).toHaveBeenCalledWith({ siteId: "site_1", search: "satin nickel handles" });
    expect(nav.push).toHaveBeenCalledWith("/app/sites/site_1/keywords/tracked");
  });

  it("says when the list is full, and won't save", async () => {
    open({ ...SEARCH_ROOM, tracked: 1000 });
    fireEvent.change(await screen.findByPlaceholderText("web design agency london"), { target: { value: "satin nickel handles" } });
    expect(screen.getByRole("button", { name: "Add the keyword" })).toBeDisabled();
  });
});

describe("Tracked websites, as picked on 5 December 2026", () => {
  const open = (role = "USER", room: unknown = WEBSITE_ROOM) => {
    nav.pathname = "/app/sites/site_1/competitors";
    answer({ ...COMPARISON, "siteTracking:trackedWebsiteRoom": room });
    return render(as(role, <TrackedWebsitesPage />));
  };

  it("its look", async () => {
    const { container } = open();
    await screen.findByText("handlestore.co.uk");
    await expectApprovedLook(container, PLAN, "MixRivals", "Visibility → Tracked websites");
  });

  it("opens Track a website, and a tracked website's move page", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Track a website" }));
    expect(nav.push).toHaveBeenLastCalledWith("/app/sites/site_1/competitors/track");
    fireEvent.click(screen.getByRole("button", { name: "Compare handlestore.co.uk with another of your websites instead" }));
    expect(nav.push).toHaveBeenLastCalledWith("/app/sites/site_1/competitors/move?website=site_rival");
  });

  it("has no move button while the company has one website of its own", async () => {
    open("USER", { ...WEBSITE_ROOM, owned: [WEBSITE_ROOM.owned[0]] });
    await screen.findByText("handlestore.co.uk");
    expect(screen.queryByRole("button", { name: /Compare handlestore\.co\.uk/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Stop tracking handlestore.co.uk" })).toBeInTheDocument();
  });

  it("asks yes or no before it stops tracking a website, and never offers to stop your own", async () => {
    open();
    await screen.findByText("handlestore.co.uk");
    expect(screen.queryByRole("button", { name: "Stop tracking morehandles.co.uk" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Stop tracking handlestore.co.uk" }));
    const dialog = await screen.findByRole("dialog");
    expect(calls.stopTracking).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Stop tracking" }));
    });
    expect(calls.stopTracking).toHaveBeenCalledWith({ siteId: "site_rival" });
  });

  it("shows no buttons to someone who can only read", async () => {
    open("READ_ONLY");
    await screen.findByText("handlestore.co.uk");
    expect(screen.queryByRole("button", { name: "Track a website" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Stop tracking|Compare handlestore/ })).toBeNull();
  });
});

describe("Track a website, as picked on 5 December 2026", () => {
  const open = () => {
    nav.pathname = "/app/sites/site_1/competitors/track";
    answer({ "siteTracking:trackedWebsiteRoom": WEBSITE_ROOM });
    return render(as("USER", <TrackWebsitePage />));
  };

  it("its look", async () => {
    const { container } = open();
    await screen.findByPlaceholderText("https://www.example.co.uk/");
    await expectApprovedLook(container, PLAN, "MixRivalAdd", "Visibility → Tracked websites → Track a website");
  });

  it("says the one host an address is saved as, and tracks it", async () => {
    open();
    fireEvent.change(await screen.findByPlaceholderText("https://www.example.co.uk/"), { target: { value: "https://www.knobsandhandles.co.uk/brass/" } });
    expect(screen.getByText("It's tracked as knobsandhandles.co.uk once you save.")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Track this website" }));
    });
    expect(calls.track).toHaveBeenCalledWith({ siteId: "site_1", address: "https://www.knobsandhandles.co.uk/brass/" });
    expect(nav.push).toHaveBeenCalledWith("/app/sites/site_1/competitors");
  });
});

describe("Move a tracked website, as picked on 5 December 2026", () => {
  const open = (room: unknown = { ...WEBSITE_ROOM, own: { siteId: "site_1", host: "morehandles.co.uk" } }) => {
    nav.pathname = "/app/sites/site_1/competitors/move";
    nav.search = "website=site_rival";
    answer({ "siteTracking:trackedWebsiteRoom": room });
    return render(as("USER", <MoveTrackedWebsitePage />));
  };

  it("its look", async () => {
    const { container } = open();
    await screen.findByRole("option", { name: "doorhandles.co.uk" });
    await expectApprovedLook(container, PLAN, "MixRivalMove", "Visibility → Tracked websites → Compare with another website");
  });

  it("offers only the company's other websites, and moves it to the one picked", async () => {
    open();
    await screen.findByRole("option", { name: "doorhandles.co.uk" });
    expect(screen.queryByRole("option", { name: "morehandles.co.uk" })).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    });
    expect(calls.move).toHaveBeenCalledWith({ siteId: "site_rival", toSiteId: "site_2" });
    expect(nav.push).toHaveBeenCalledWith("/app/sites/site_1/competitors");
  });

  it("says so when there's no other website to compare it with", async () => {
    open({ ...WEBSITE_ROOM, owned: [WEBSITE_ROOM.owned[0]] });
    expect(await screen.findByText("You have no other website to compare it with.")).toBeInTheDocument();
  });
});

// The same pages copied inside the website's Settings (Anthony, 5 December 2026: "we need to stay inside the section", then
// "copy them, don't move them"): every add, track and move page is Settings' own, and no row opens a page outside it.
describe("Tracked keywords and tracked websites inside Settings, 5 December 2026", () => {
  const inSettings = (page: React.ReactNode) => as("USER", <TrackingInSettingsContext.Provider value>{page}</TrackingInSettingsContext.Provider>);

  it("Tracked keywords adds in Settings, and a search opens nothing", async () => {
    nav.pathname = "/app/settings/websites/site_1/tracked-searches";
    answer({ "siteGoogle:listSearches": SEARCHES, "siteTracking:trackedSearchRoom": SEARCH_ROOM });
    render(inSettings(<TrackedSearchesPage />));
    const search = await screen.findByText("matt black door handles");
    expect(search).not.toHaveAttribute("href");
    fireEvent.click(search);
    expect(nav.push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Add a keyword" }));
    expect(nav.push).toHaveBeenLastCalledWith("/app/settings/websites/site_1/tracked-searches/add");
  });

  it("Add a search leads back to Settings' list", async () => {
    nav.pathname = "/app/settings/websites/site_1/tracked-searches/add";
    answer({ "siteTracking:trackedSearchRoom": SEARCH_ROOM });
    render(inSettings(<AddTrackedSearchPage />));
    expect(await screen.findByRole("link", { name: /Tracked keywords/ })).toHaveAttribute("href", "/app/settings/websites/site_1/tracked-searches");
  });

  it("Tracked websites tracks and moves in Settings, and a website opens nothing", async () => {
    nav.pathname = "/app/settings/websites/site_1/tracked-websites";
    answer({ ...COMPARISON, "siteTracking:trackedWebsiteRoom": WEBSITE_ROOM });
    render(inSettings(<TrackedWebsitesPage />));
    expect(await screen.findByText("handlestore.co.uk")).not.toHaveAttribute("href");
    expect(screen.getByText("How your traffic and keywords compare with the websites you track.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Track a website" }));
    expect(nav.push).toHaveBeenLastCalledWith("/app/settings/websites/site_1/tracked-websites/track");
    fireEvent.click(screen.getByRole("button", { name: "Compare handlestore.co.uk with another of your websites instead" }));
    expect(nav.push).toHaveBeenLastCalledWith("/app/settings/websites/site_1/tracked-websites/move?website=site_rival");
  });
});
