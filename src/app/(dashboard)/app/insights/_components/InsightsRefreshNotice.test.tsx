import { cleanup, renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { afterEach, describe, expect, test, vi } from "vitest";
import { useQuery } from "convex/react";
import { INSIGHT_RUN_STAGES } from "@/convex/utils/insightRunStages";
import en from "@/messages/en.json";
import it from "@/messages/it.json";
import { InsightsRefreshNotice } from "./InsightsRefreshNotice";

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), usePathname: () => "/app/insights" }));
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));
afterEach(cleanup);

const run = { siteId: "site", host: "morehandles.co.uk", status: "RUNNING", updatedAt: Date.parse("2026-10-26T12:00:00Z"), recorded: true, stages: INSIGHT_RUN_STAGES.map((stage) => ({ stage, status: "SUCCESS" })) };

describe("whole-section refresh wording", () => {
  test("shows continuing work even when other sections have finished", () => {
    vi.mocked(useQuery).mockReturnValue([{ ...run, stages: run.stages.map((stage) => stage.stage === "Page reviews" ? { ...stage, status: "PENDING" } : stage) }]);
    render(<InsightsRefreshNotice />);
    expect(screen.getByRole("status")).toHaveTextContent("is updating. 13 of 14 sections are done.");
    expect(screen.getByRole("status")).toHaveTextContent("Your earlier results are still here.");
  });
  test("a run labelled successful still names its unfinished section", () => {
    vi.mocked(useQuery).mockReturnValue([{ ...run, status: "SUCCESS", stages: run.stages.map((stage) => stage.stage === "Page reviews" ? { ...stage, status: "FAILED" } : stage) }]);
    render(<InsightsRefreshNotice />);
    expect(screen.getByRole("status")).toHaveTextContent("didn't finish updating. The sections left to finish are page reviews.");
  });
  test("only a finished run with every required stage gets the completion message", () => {
    vi.mocked(useQuery).mockReturnValue([{ ...run, status: "SUCCESS" }]);
    render(<InsightsRefreshNotice />);
    expect(screen.getByRole("status")).toHaveTextContent("Every section of Insights for morehandles.co.uk was updated on");
  });
  test("older runs without section outcomes do not claim a verified refresh", () => {
    vi.mocked(useQuery).mockReturnValue([{ ...run, status: "SUCCESS", recorded: false, stages: [] }]);
    render(<InsightsRefreshNotice />);
    expect(screen.getByRole("status")).toHaveTextContent("didn't save how each section went. It may not have finished.");
  });
  // Search ownership came in on 26 October 2026 with no words, so a run it held up crashed the notice with MISSING_MESSAGE
  // until 2 December. Every step a run records needs its words in each language.
  test("every step a run records is named in English and Italian", () => {
    for (const messages of [en, it]) {
      const named = messages.insights.refresh.stages as Record<string, string>;
      expect(INSIGHT_RUN_STAGES.filter((stage) => !named[stage]?.trim())).toEqual([]);
    }
  });
  // Anthony, 2 December 2026, "fix these": the notice's "Unfinished:" line, and the colons and the semicolon beside it.
  test("says each state in plain sentences, with no colon or semicolon joining two ideas", () => {
    for (const messages of [en, it]) {
      const lines = Object.entries(messages.insights.refresh).filter(([key]) => key !== "stages").map(([, line]) => line as string);
      expect(lines.filter((line) => /[:;]/.test(line))).toEqual([]);
    }
  });
  test("names an unfinished Search ownership step", () => {
    vi.mocked(useQuery).mockReturnValue([{ ...run, status: "SUCCESS", stages: run.stages.map((stage) => stage.stage === "Search ownership" ? { ...stage, status: "FAILED" } : stage) }]);
    render(<InsightsRefreshNotice />);
    expect(screen.getByRole("status")).toHaveTextContent("The sections left to finish are which page should own each search.");
  });
});
