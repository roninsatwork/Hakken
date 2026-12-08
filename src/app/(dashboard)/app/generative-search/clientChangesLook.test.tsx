import { act, cleanup, fireEvent, renderWithProviders as render, screen, waitFor } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useScreenDay } from "@/src/test/realTime";
import { useMutation, useQuery } from "convex/react";

import { answerQueries, convexPath } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import { AccessLevelProvider } from "@/src/ui/components/screens/AccessLevel";
import { TrackingInSettingsContext } from "../_components/trackingPaths";
import GenerativeTrackedPage from "./[siteId]/tracked/page";
import AddTrackedQuestionPage from "./[siteId]/tracked/add/page";
import ChangeTrackedQuestionPage from "./[siteId]/tracked/change/page";
import AddFanOutSearchPage from "./[siteId]/fan-out/add/page";
import ChangeFanOutSearchPage from "./[siteId]/fan-out/change/page";

/**
 * The client's own changes to its questions and searches (docs/plans/active/clients-make-their-own-changes-plan-2026-12-05.md),
 * held to the boards Anthony approved on 5 December 2026 ("Yes, that's it"; docs/plans/assets/clients-add-their-own/):
 * Tracked AI searches with its change, pause and stop, and the four pages with fields. Each is rendered with sample figures
 * in English and read as the outline saved beside its board. Fan-out queries itself is in generativeSearchLook.test.tsx
 * and fan-out/page.test.tsx.
 */

const nav = vi.hoisted(() => ({ pathname: "/app/generative-search/site_1/tracked", search: "", push: vi.fn() }));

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

const PLAN = "clients-add-their-own";
const MATT = "Which UK shop sells the best matt black door handles?";
const KITCHEN = "Where can I buy kitchen cabinet handles online in the UK?";
const GEORGIAN = "Who sells door handles for a Georgian house?";
const at = (iso: string) => Date.parse(iso);

const SITE = {
  siteId: "site_1", host: "morehandles.co.uk", relationship: "OWNED", ofHost: null, ofSiteId: null, websiteId: "w_you", placeLabel: "United Kingdom",
  holds: [{ siteId: "site_1", host: "morehandles.co.uk", relationship: "OWNED", ofHost: null, ofSiteId: null, iconUrl: null }],
  checked: true, lastCheckedAt: at("2026-11-15T04:48:06Z"), latestDay: "2026-11-15", nextRunAt: null, heldFrom: "2026-10-05",
  counts: { aiNamed: 4, aiAsked: 4, questionsSetUp: true, questionsPaused: false },
};

/** Three questions, the oldest paused: it isn't asked or charged, but counts towards the 25. */
const TRACKED = {
  rows: [
    { prompt: MATT, engines: ["chatgpt", "perplexity", "claude"], answeredBy: 3, namedYou: 1, addedAt: at("2026-11-22T10:06:00Z"), isActive: true },
    { prompt: KITCHEN, engines: ["chatgpt", "perplexity", "claude"], answeredBy: 3, namedYou: 0, addedAt: at("2026-10-02T09:00:00Z"), isActive: true },
    { prompt: GEORGIAN, engines: ["chatgpt", "perplexity", "claude"], answeredBy: 3, namedYou: 1, addedAt: at("2026-09-20T09:00:00Z"), isActive: false },
  ],
  perCheck: 6,
  limit: 25,
};

/** Fan-out queries' list, as the two search pages read it: one search an assistant ran, one the company added. */
const angle = (prompt: string, query: string) => ({
  key: `${prompt}::${query}`, angle: query, prompt, query: query.toLowerCase(), queryText: query, otherWordings: [], intent: "BUYING", engines: ["chatgpt"],
  timesSeen: 4, lastSeenDay: "2026-11-15", position: null, page: null, tracked: true,
});
const ANGLES = {
  rows: [angle(KITCHEN, "Kitchen cabinet handles UK")],
  added: [{ key: `${MATT}::own`, prompt: MATT, query: "matt black lever handles", queryText: "Matt black lever handles", intent: null, tracked: true }],
  cut: null, own: true, wordings: 2, built: true, audit: null, tracking: { count: 2, limit: 200 }, assistants: ["chatgpt", "perplexity", "claude"],
};

const calls = vi.hoisted(() => ({
  stop: vi.fn(), pause: vi.fn(), track: vi.fn(), changeQuestion: vi.fn(), addSearch: vi.fn(), changeSearch: vi.fn(),
}));

function answer(queries: Record<string, unknown>) {
  vi.mocked(useQuery).mockImplementation(answerQueries(queries));
  vi.mocked(useMutation).mockImplementation(((reference: unknown) => {
    const name = convexPath(reference);
    if (name.endsWith("stopTracking")) return calls.stop;
    if (name.endsWith("pauseTrackedQuestion")) return calls.pause;
    if (name.endsWith("trackQuestion")) return calls.track;
    if (name.endsWith("changeTrackedQuestion")) return calls.changeQuestion;
    if (name.endsWith("addSiteFanOutQuery")) return calls.addSearch;
    if (name.endsWith("changeSiteFanOutQuery")) return calls.changeSearch;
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
  for (const call of Object.values(calls)) call.mockReset().mockResolvedValue(null);
  calls.addSearch.mockResolvedValue({ ticked: true });
  calls.changeSearch.mockResolvedValue({ ticked: true });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Tracked AI searches, as approved on 5 December 2026", () => {
  const open = (role = "USER") => {
    nav.pathname = "/app/generative-search/site_1/tracked";
    answer({ "sites:getMySite": SITE, "generativeAsk:trackedQuestions": TRACKED });
    return render(as(role, <GenerativeTrackedPage />));
  };

  it("its look", async () => {
    const { container } = open();
    await screen.findByText(MATT);
    await expectApprovedLook(container, PLAN, "Tracked", "Generative Search → Tracked AI searches");
  });

  it("counts every question it tracks, but charges only those asked", async () => {
    open();
    await screen.findByText(MATT);
    expect(screen.getByText("You can track up to 25")).toBeInTheDocument();
    // Two questions asked at 6 credits each; the paused one costs nothing.
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("6 credits for each question asked")).toBeInTheDocument();
    expect(screen.getByText("Out of the 3 questions you track")).toBeInTheDocument();
  });

  it("says which are asked and which are paused, newest first", async () => {
    open();
    await screen.findByText(MATT);
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent(`${MATT}Asked at every check`);
    expect(rows[2]).toHaveTextContent(`${GEORGIAN}Paused`);
  });

  it("opens Add a question, and a question's own Change page", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Add a question" }));
    expect(nav.push).toHaveBeenLastCalledWith("/app/generative-search/site_1/tracked/add");
    fireEvent.click(screen.getByRole("button", { name: `Change “${KITCHEN}”` }));
    expect(nav.push).toHaveBeenLastCalledWith(`/app/generative-search/site_1/tracked/change?question=${encodeURIComponent(KITCHEN)}`);
  });

  // The same page copied inside the website's Settings (Anthony, 5 December 2026: "copy them, don't move them"): its
  // add and change pages are Settings' own, and a question opens nothing outside Settings.
  it("keeps every link inside Settings when it's open there", async () => {
    nav.pathname = "/app/settings/websites/site_1/tracked-questions";
    answer({ "sites:getMySite": SITE, "generativeAsk:trackedQuestions": TRACKED });
    render(as("USER", <TrackingInSettingsContext.Provider value><GenerativeTrackedPage /></TrackingInSettingsContext.Provider>));
    expect(await screen.findByText(KITCHEN)).not.toHaveAttribute("href");
    expect(screen.queryByText("Click a question to see every answer to it.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Add a question" }));
    expect(nav.push).toHaveBeenLastCalledWith("/app/settings/websites/site_1/tracked-questions/add");
    fireEvent.click(screen.getByRole("button", { name: `Change “${KITCHEN}”` }));
    expect(nav.push).toHaveBeenLastCalledWith(`/app/settings/websites/site_1/tracked-questions/change?question=${encodeURIComponent(KITCHEN)}`);
  });

  it("pauses a question, and asks a paused one again", async () => {
    open();
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: `Pause “${MATT}”` }));
    });
    expect(calls.pause).toHaveBeenCalledWith({ siteId: "site_1", prompt: MATT, paused: true });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: `Ask “${GEORGIAN}” again at every check` }));
    });
    expect(calls.pause).toHaveBeenLastCalledWith({ siteId: "site_1", prompt: GEORGIAN, paused: false });
  });

  it("stops tracking a question only after a yes that names it", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: `Stop tracking “${KITCHEN}”` }));
    expect(await screen.findByText("Stop tracking this question?")).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`^“${KITCHEN.replace(/[?]/g, "\\?")}” won't be asked again\\.`))).toBeInTheDocument();
    expect(calls.stop).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Stop tracking" }));
    await waitFor(() => expect(calls.stop).toHaveBeenCalledWith({ siteId: "site_1", prompt: KITCHEN }));
  });

  it.each(["READ_ONLY", "AUDITOR"])("shows %s the questions and no buttons", async (role) => {
    open(role);
    await screen.findByText(MATT);
    expect(screen.queryByRole("button", { name: "Add a question" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^(Change|Pause|Stop tracking) “/ })).toBeNull();
    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).not.toContain("Change, pause or stop tracking");
  });
});

describe("Add a question, as approved on 5 December 2026", () => {
  const open = (role = "USER") => {
    nav.pathname = "/app/generative-search/site_1/tracked/add";
    answer({ "sites:getMySite": SITE, "generativeAsk:trackedQuestions": TRACKED });
    return render(as(role, <AddTrackedQuestionPage />));
  };

  it("its look", async () => {
    const { container } = open();
    await screen.findByText(/A tracked question costs 6 credits at every check/);
    await expectApprovedLook(container, PLAN, "TrackedAdd", "Generative Search → Tracked AI searches → Add a question");
  });

  it("says what a question costs, then tracks the words typed and goes back", async () => {
    open();
    expect(await screen.findByText("A tracked question costs 6 credits at every check. You're tracking 3 questions. You can track up to 25.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Your question"), { target: { value: "  Who sells brass door knobs in the UK?  " } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Track this question" }));
    });
    expect(calls.track).toHaveBeenCalledWith({ siteId: "site_1", question: "Who sells brass door knobs in the UK?" });
    expect(nav.push).toHaveBeenCalledWith("/app/generative-search/site_1/tracked");
  });

  it("tells someone who can only read, in place of the form", async () => {
    open("READ_ONLY");
    expect(await screen.findByText("Your account can read Generative Search, not change it.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Your question")).toBeNull();
  });
});

describe("Change the question, as approved on 5 December 2026", () => {
  const open = (question: string) => {
    nav.pathname = "/app/generative-search/site_1/tracked/change";
    nav.search = `question=${encodeURIComponent(question)}`;
    answer({ "sites:getMySite": SITE, "generativeAsk:trackedQuestions": TRACKED });
    return render(as("USER", <ChangeTrackedQuestionPage />));
  };

  it("its look", async () => {
    const { container } = open(KITCHEN);
    await screen.findByDisplayValue(KITCHEN);
    await expectApprovedLook(container, PLAN, "TrackedEdit", "Generative Search → Tracked AI searches → Change the question");
  });

  it("starts from the question's words and saves the new ones", async () => {
    open(KITCHEN);
    const field = await screen.findByDisplayValue(KITCHEN);
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.change(field, { target: { value: "Where can I buy kitchen drawer handles online in the UK?" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
    });
    expect(calls.changeQuestion).toHaveBeenCalledWith({ siteId: "site_1", prompt: KITCHEN, to: "Where can I buy kitchen drawer handles online in the UK?" });
    expect(nav.push).toHaveBeenCalledWith("/app/generative-search/site_1/tracked");
  });

  it("says so when the question isn't tracked any more", async () => {
    open("Who sells door knockers?");
    expect(await screen.findByText("That question isn't tracked any more.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });
});

describe("Add a search, as approved on 5 December 2026", () => {
  const open = (tracked: typeof TRACKED = TRACKED) => {
    nav.pathname = "/app/generative-search/site_1/fan-out/add";
    answer({ "sites:getMySite": SITE, "generativeAsk:trackedQuestions": tracked, "siteAngles:listAngles": ANGLES });
    return render(as("USER", <AddFanOutSearchPage />));
  };

  it("its look", async () => {
    const { container } = open();
    await screen.findByText("You're tracking 2 searches. You can track up to 200.");
    await expectApprovedLook(container, PLAN, "FanOutAdd", "Generative Search → Fan-out queries → Add a search");
  });

  it("puts the search under the question chosen, the newest to start, and goes back", async () => {
    open();
    const question = await screen.findByLabelText("Question");
    expect(question).toHaveValue(MATT);
    expect(Array.from((question as HTMLSelectElement).options).map((option) => option.value)).toEqual([MATT, KITCHEN, GEORGIAN]);
    fireEvent.change(question, { target: { value: KITCHEN } });
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "soft close cabinet hinges" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add the search" }));
    });
    expect(calls.addSearch).toHaveBeenCalledWith({ siteId: "site_1", prompt: KITCHEN, queryText: "soft close cabinet hinges" });
    expect(nav.push).toHaveBeenCalledWith("/app/generative-search/site_1/fan-out");
  });

  it("asks for a tracked question first when there's none", async () => {
    open({ ...TRACKED, rows: [] });
    expect(await screen.findByText("Add a question on Tracked AI searches first. Each search on Fan-out queries belongs to a question you track.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Search")).toBeNull();
  });
});

describe("Change the search, as approved on 5 December 2026", () => {
  const open = (question: string, search: string) => {
    nav.pathname = "/app/generative-search/site_1/fan-out/change";
    nav.search = `question=${encodeURIComponent(question)}&search=${encodeURIComponent(search)}`;
    answer({ "sites:getMySite": SITE, "siteAngles:listAngles": ANGLES });
    return render(as("USER", <ChangeFanOutSearchPage />));
  };

  it("its look", async () => {
    const { container } = open(MATT, "matt black lever handles");
    await screen.findByDisplayValue("Matt black lever handles");
    await expectApprovedLook(container, PLAN, "FanOutEdit", "Generative Search → Fan-out queries → Change the search");
  });

  it("starts from the search's words, under its question, and saves the new ones", async () => {
    open(KITCHEN, "kitchen cabinet handles uk");
    const field = await screen.findByDisplayValue("Kitchen cabinet handles UK");
    expect(screen.getByText(`For “${KITCHEN}”`)).toBeInTheDocument();
    fireEvent.change(field, { target: { value: "kitchen cupboard handles uk" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
    });
    expect(calls.changeSearch).toHaveBeenCalledWith({ siteId: "site_1", prompt: KITCHEN, from: "kitchen cabinet handles uk", queryText: "kitchen cupboard handles uk" });
    expect(nav.push).toHaveBeenCalledWith("/app/generative-search/site_1/fan-out");
  });

  it("says so when the search isn't on the question's list any more", async () => {
    open(KITCHEN, "brass door knobs");
    expect(await screen.findByText("That search isn't on this question's list any more.")).toBeInTheDocument();
  });
});
