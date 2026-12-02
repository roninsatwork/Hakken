import { cleanup, fireEvent, renderWithProviders as render, screen, waitFor, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMutation, useQuery } from "convex/react";
import { answerQueries, convexPath } from "@/src/test/siteViewFixtures";
import CompanyPlanAndCreditsPage from "./page";
import AddExtraPackPage from "./extra/page";

/**
 * A company's Plan and credits tab and its Add an extra pack page (plans-and-credit-packs-plan-2026-12-02.md): what
 * the company asked for, its credits, its plan and monthly pack, each pack it was given, and a one-off extra.
 */

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
const push = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/companies/acme/plan",
  useSearchParams: () => new URLSearchParams(""),
  useRouter: () => ({ replace: vi.fn(), push, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ id: "acme" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());

const DAY = Date.parse("2026-12-02T12:00:00Z");
const DATA = {
  companyName: "Period House Group",
  planId: "plan_standard",
  plans: [{ planId: "plan_standard", name: "Standard", priceGBP: 150 }],
  packId: "pack_50",
  packs: [
    { packId: "pack_25", priceGBP: 25, credits: 500, active: true },
    { packId: "pack_50", priceGBP: 50, credits: 1000, active: true },
    { packId: "pack_100", priceGBP: 100, credits: 2000, active: true },
  ],
  stripeManaged: false,
  leftNow: 1271,
  lastMonth: { month: "2026-11", used: 1088 },
  monthBefore: { month: "2026-10", used: 641 },
  monthlyPack: { priceGBP: 50, credits: 1000 },
  soonest: { left: 271, endsAt: Date.parse("2027-11-01T00:00:00Z") },
  requests: [{ requestId: "ask_1", ask: "monthly", priceGBP: 100, credits: 2000, at: DAY, by: "Client" }],
  batches: [
    { batchId: "b_dec", source: "pack", month: "2026-12", day: "2026-12-01", priceGBP: 50, granted: 1000, left: 1000, endsAt: Date.parse("2027-12-01T00:00:00Z") },
    { batchId: "b_nov", source: "pack", month: "2026-11", day: "2026-11-01", priceGBP: 50, granted: 1000, left: 271, endsAt: Date.parse("2027-11-01T00:00:00Z") },
  ],
};

let save: ReturnType<typeof vi.fn>;
let addExtra: ReturnType<typeof vi.fn>;

beforeEach(() => {
  push.mockReset();
  vi.mocked(useQuery).mockReset();
  vi.mocked(useQuery).mockImplementation(answerQueries({ "creditPacks:companyPlanAndCredits": DATA }));
  save = vi.fn(async () => ({ packGivenNow: false }));
  addExtra = vi.fn(async () => "batch_new");
  vi.mocked(useMutation).mockImplementation(((reference: unknown) => {
    const name = convexPath(reference);
    if (name.includes("saveCompanyPlanAndPack")) return save;
    if (name.includes("addCompanyExtraPack")) return addExtra;
    return vi.fn();
  }) as never);
});
afterEach(cleanup);

describe("a company's Plan and credits", () => {
  it("says what the company asked for, its credits and each month's pack", () => {
    render(<CompanyPlanAndCreditsPage />);
    expect(screen.getByText(/Period House Group asked for the £100 monthly pack on Wednesday 2 December/)).toBeInTheDocument();
    expect(screen.getByText("1,271")).toBeInTheDocument();
    expect(screen.getByText("271 of them end on 1 November 2027")).toBeInTheDocument();
    expect(screen.getByText("Used in November 2026")).toBeInTheDocument();
    expect(screen.getByText("£50, added on the 1st")).toBeInTheDocument();
    expect(screen.getByText("2 months")).toBeInTheDocument();
    expect(screen.getByText("December 2026")).toBeInTheDocument();
  });

  it("saves its plan and a new monthly pack", async () => {
    render(<CompanyPlanAndCreditsPage />);
    fireEvent.change(screen.getByLabelText("Monthly pack"), { target: { value: "pack_100" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(save).toHaveBeenCalledWith({ companyId: "acme", planId: "plan_standard", packId: "pack_100" }));
  });

  it("an extra pack is added from its own page and goes back to the tab", async () => {
    render(<AddExtraPackPage />);
    const card = screen.getByRole("heading", { name: "Extra pack" }).closest("section") as HTMLElement;
    fireEvent.change(within(card).getByLabelText("Pack"), { target: { value: "pack_50" } });
    expect(screen.getByText(/Period House Group will have 2,271 credits/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add pack" }));
    await waitFor(() => expect(addExtra).toHaveBeenCalledWith({ companyId: "acme", packId: "pack_50" }));
    expect(push).toHaveBeenCalledWith("/admin/companies/acme/plan");
  });
});
