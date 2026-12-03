import { act, fireEvent, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";
import { useScreenDay } from "@/src/test/realTime";
import { useMutation, useQuery } from "convex/react";

import { LISTS, LOOKUPS, SETUP, STARTS, answerResearch } from "@/src/test/keywordResearchFixtures";
import KeywordResearchPage from "./page";

const nav = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
// The shared mock, with the values a wording is given written after its key.
vi.mock("next-intl", async () => {
  const base = (await import("@/src/test/screenMocks")).nextIntl();
  return {
    ...base,
    useTranslations: (namespace: string) => {
      const t = (key: string, values?: Record<string, unknown>) => [`${namespace}.${key}`, ...Object.values(values ?? {})].join(" ");
      return Object.assign(t, { rich: t, has: () => false });
    },
  };
});
vi.mock("next/navigation", () => ({
  usePathname: () => "/app/keyword-research",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ replace: vi.fn(), push: nav.push, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({}),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/ui/components/layout/Header", () => ({ default: () => null }));
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

function open(answers: { setup?: unknown; lookups?: unknown } = {}) {
  const mutation = answerResearch({
    "keywordResearch:researchSetup": answers.setup ?? SETUP,
    "keywordResearch:pastLookups": answers.lookups ?? LOOKUPS,
    "keywordResearch:researchLists": LISTS,
    "keywordResearchCompetitors:competitorStarts": STARTS,
  });
  render(<KeywordResearchPage />);
  return mutation;
}

/**
 * Keyword research → Look up (board LookUp2 of keyword-research-four-pages-plan-2026-12-03.md): one search line, the
 * country and the website as chips, what it costs, then the last few lookups.
 */
describe("Keyword research's Look up page", () => {
  beforeEach(() => {
    // A fixed day, the one after the fixtures' newest: the screens' calendar periods count from today (AGENTS.md, "A test whose rows carry fixed days runs on a fixed day").
    useScreenDay("2026-10-02");
    vi.mocked(useQuery).mockReset();
    vi.mocked(useMutation).mockReset();
    nav.push.mockClear();
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("draws the search line, the country and website chips, what it costs, and the last lookups", () => {
    open();

    expect(screen.getByRole("heading", { name: "keywordResearch.lookUp.title" })).toBeInTheDocument();
    expect(screen.getByText("keywordResearch.lookUp.lineTitle")).toBeInTheDocument();
    expect(screen.getByText("keywordResearch.lookUp.costCredits 2 30")).toBeInTheDocument();
    // The country opens on the first website's home, and every website can be measured against, or none.
    expect(screen.getByLabelText("keywordResearch.lookUp.country")).toHaveValue("2826");
    expect(screen.getByRole("option", { name: "keywordResearch.lookUp.home United Kingdom" })).toBeInTheDocument();
    const site = screen.getByLabelText("keywordResearch.lookUp.yourWebsite");
    expect(within(site).getAllByRole("option").map((option) => option.textContent)).toEqual(["acme-agency.test", "acme-agency.ie", "keywordResearch.lookUp.noWebsite"]);

    // The last lookups, newest first, each opening its own page, then the way to every one.
    expect(screen.getByText("keywordResearch.recent.title")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "web design agency" })).toHaveAttribute("href", "/app/keyword-research/lookup_1");
    expect(screen.getByRole("link", { name: "brand identity prism" })).toHaveAttribute("href", "/app/keyword-research/lookup_2");
    expect(screen.getByRole("link", { name: /keywordResearch\.recent\.more/ })).toHaveAttribute("href", "/app/keyword-research/past");
  });

  it("shows only the newest five lookups", () => {
    const many = Array.from({ length: 7 }, (_, index) => ({ ...LOOKUPS[0], lookupId: `lookup_${index}`, keyword: `keyword ${index}` }));
    open({ lookups: many });

    expect(screen.getByRole("link", { name: "keyword 4" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "keyword 5" })).not.toBeInTheDocument();
  });

  it("looks up what was typed, split by commas or lines, in the country and against the website chosen, and opens the first lookup", async () => {
    const mutation = open();

    fireEvent.change(screen.getByLabelText("keywordResearch.lookUp.yourWebsite"), { target: { value: "site_2" } });
    // A website's own country is where its keywords are looked up first.
    expect(screen.getByLabelText("keywordResearch.lookUp.country")).toHaveValue("2372");
    fireEvent.change(screen.getByLabelText("keywordResearch.lookUp.keywords"), { target: { value: "web design dublin, Web design  Dublin,webflow agency" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "keywordResearch.lookUp.button" }));
    });

    expect(mutation("lookUp")).toHaveBeenCalledWith({ keywords: ["web design dublin", "webflow agency"], locationCode: 2372, siteId: "site_2" });
    expect(nav.push).toHaveBeenCalledWith("/app/keyword-research/lookup_new");
  });

  it("looks up against no website when none is chosen", async () => {
    const mutation = open();

    fireEvent.change(screen.getByLabelText("keywordResearch.lookUp.yourWebsite"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("keywordResearch.lookUp.keywords"), { target: { value: "brand strategy" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "keywordResearch.lookUp.button" }));
    });

    expect(mutation("lookUp")).toHaveBeenCalledWith({ keywords: ["brand strategy"], locationCode: 2826 });
  });

  it("holds more keywords than the limit back, saying so", () => {
    open({ setup: { ...SETUP, limits: { ...SETUP.limits, keywordsPerLookup: 1 } } });

    fireEvent.change(screen.getByLabelText("keywordResearch.lookUp.keywords"), { target: { value: "one, two" } });

    expect(screen.getByText("keywordResearch.lookUp.tooMany 2 1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "keywordResearch.lookUp.button" })).toBeDisabled();
  });

  it("shows a read-only account its last lookups, with nothing that buys", () => {
    open({ setup: { ...SETUP, canLookUp: false } });

    expect(screen.queryByText("keywordResearch.lookUp.lineTitle")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "keywordResearch.lookUp.button" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "web design agency" })).toBeInTheDocument();
  });
});
