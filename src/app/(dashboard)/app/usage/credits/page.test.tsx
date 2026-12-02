import { cleanup, fireEvent, renderWithProviders as render, screen, waitFor } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMutation, useQuery } from "convex/react";
import { answerQueries, convexPath } from "@/src/test/siteViewFixtures";
import { useScreenDay } from "@/src/test/realTime";
import UsageCreditsPage from "./page";

/**
 * Usage → Credits (plans-and-credit-packs-plan-2026-12-02.md, the Credits board): the client's monthly pack and asking
 * for another from the 1st, an extra pack for this month, and the credits each pack added.
 */

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => "/app/usage/credits",
  useSearchParams: () => new URLSearchParams(""),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({}),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/ui/components/layout/Header", () => ({ default: () => null }));
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

const PACKS = [
  { packId: "pack_25", priceGBP: 25, credits: 500, active: true },
  { packId: "pack_50", priceGBP: 50, credits: 1000, active: true },
];
const CREDITS = {
  onPlan: true,
  monthlyPack: PACKS[0],
  packs: PACKS,
  leftNow: 144,
  nextPackAt: Date.parse("2027-01-01T00:00:00Z"),
  requests: [],
  batches: [
    { batchId: "b_dec", source: "pack", month: "2026-12", day: "2026-12-01", priceGBP: 25, granted: 500, left: 144, endsAt: Date.parse("2027-12-01T00:00:00Z") },
    { batchId: "b_nov", source: "pack", month: "2026-11", day: "2026-11-01", priceGBP: 25, granted: 500, left: 0, endsAt: Date.parse("2027-11-01T00:00:00Z") },
  ],
};

let ask: ReturnType<typeof vi.fn>;

beforeEach(() => {
  useScreenDay("2026-12-02");
  vi.mocked(useQuery).mockReset();
  vi.mocked(useQuery).mockImplementation(answerQueries({ "creditPacks:myCredits": CREDITS, "creditUsage:usageSummary": null }));
  ask = vi.fn(async () => "ask_1");
  vi.mocked(useMutation).mockImplementation(((reference: unknown) => (convexPath(reference).includes("askForPack") ? ask : vi.fn())) as never);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Usage → Credits", () => {
  it("shows the monthly pack and each month's credits, and asks for a bigger pack from the 1st", async () => {
    render(<UsageCreditsPage />);
    expect(screen.getByText(/Your new pack starts on 1 January/)).toBeInTheDocument();
    expect(screen.getByText("2 months")).toBeInTheDocument();
    expect(screen.getByText("December 2026")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Pack"), { target: { value: "pack_50" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask for this pack" }));
    await waitFor(() => expect(ask).toHaveBeenCalledWith({ ask: "monthly", packId: "pack_50" }));
  });

  it("asks for an extra pack for this month, on January's invoice", async () => {
    render(<UsageCreditsPage />);
    expect(screen.getByText(/put it on your January invoice/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ask for an extra pack" }));
    await waitFor(() => expect(ask).toHaveBeenCalledWith({ ask: "extra", packId: "pack_25" }));
  });

  it("a company with no plan is told packs come with one, and offered nothing to ask for", () => {
    vi.mocked(useQuery).mockImplementation(answerQueries({ "creditPacks:myCredits": { ...CREDITS, onPlan: false, monthlyPack: null, batches: [] }, "creditUsage:usageSummary": null }));
    render(<UsageCreditsPage />);
    expect(screen.getByText("Credit packs come with a plan. Ask us to set one up.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ask for this pack" })).not.toBeInTheDocument();
  });
});
