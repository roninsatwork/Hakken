import { cleanup, fireEvent, renderWithProviders as render, screen, waitFor } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { answerQueries, convexPath } from "@/src/test/siteViewFixtures";
import PlansPage from "./page";
import { PlanEditor } from "./_components/PlanEditor";

/**
 * Admin → Settings → Plans and a plan's own page (plans-and-credit-packs-plan-2026-12-02.md): one lean row a plan,
 * each opening its page, and the page saving what was a pop-up.
 */

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
const push = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/settings/plans",
  useSearchParams: () => new URLSearchParams(""),
  useRouter: () => ({ replace: vi.fn(), push, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({}),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());

const PLANS = [
  { _id: "plan_standard", _creationTime: 1, name: "Standard", messageLimit: -1, priceGBP: 150, grantedModules: ["tasks", "calls"], isActive: true, createdAt: 1 },
  { _id: "plan_old", _creationTime: 1, name: "Old tier", messageLimit: -1, priceGBP: 49, grantedModules: [], isActive: false, createdAt: 1 },
];

let createPlan: ReturnType<typeof vi.fn>;
let updatePlan: ReturnType<typeof vi.fn>;

beforeEach(() => {
  push.mockReset();
  vi.mocked(useQuery).mockReset();
  vi.mocked(useQuery).mockImplementation(answerQueries({ "plans:planCompanyCounts": [{ planId: "plan_standard", companies: 6 }, { planId: "plan_old", companies: 0 }] }));
  // The server searches: here, by name, as its search index would.
  vi.mocked(usePaginatedQuery).mockImplementation(((_query: unknown, args: { searchTerm?: string }) => {
    const term = (args?.searchTerm ?? "").toLowerCase();
    return { results: PLANS.filter((plan) => plan.name.toLowerCase().includes(term)), status: "Exhausted", isLoading: false, loadMore: vi.fn() };
  }) as never);
  createPlan = vi.fn(async () => "plan_new");
  updatePlan = vi.fn(async () => null);
  vi.mocked(useMutation).mockImplementation(((reference: unknown) => {
    const name = convexPath(reference);
    if (name.includes("createPlan")) return createPlan;
    if (name.includes("updatePlan")) return updatePlan;
    return vi.fn();
  }) as never);
});
afterEach(cleanup);

describe("Plans", () => {
  it("lists each plan on one line, each opening its own page; the search narrows it", () => {
    render(<PlansPage />);
    expect(screen.getByRole("heading", { name: "Plans" })).toBeInTheDocument();
    expect(screen.getByText("2 plans")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Standard" })).toHaveAttribute("href", "/admin/settings/plans/plan_standard");
    expect(screen.getByText("£150")).toBeInTheDocument();
    expect(screen.getByText("Switched off")).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("Find a plan…"), { target: { value: "old" } });
    expect(screen.queryByText("Standard")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add a plan" }));
    expect(push).toHaveBeenCalledWith("/admin/settings/plans/new");
  });

  it("a new plan is saved from its own page, at no message limit", async () => {
    render(<PlanEditor plan={null} />);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Standard" } });
    fireEvent.change(screen.getByLabelText("Price a month"), { target: { value: "£150" } });
    fireEvent.click(screen.getByRole("button", { name: "Save plan" }));
    await waitFor(() => expect(createPlan).toHaveBeenCalledWith({ name: "Standard", messageLimit: -1, priceGBP: 150, grantedModules: [], isActive: true }));
    expect(push).toHaveBeenCalledWith("/admin/settings/plans/plan_new");
  });

  it("a plan's page changes its price and what it switches on", async () => {
    render(<PlanEditor plan={{ planId: "plan_standard" as never, name: "Standard", priceGBP: 150, grantedModules: ["tasks"], isActive: true, companies: 6 }} />);
    expect(screen.getByText("£150 a month. You send each company its invoice yourself.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Price a month"), { target: { value: "175" } });
    fireEvent.click(screen.getByLabelText("Calls"));
    fireEvent.click(screen.getByRole("button", { name: "Save plan" }));
    await waitFor(() => expect(updatePlan).toHaveBeenCalledWith({ id: "plan_standard", name: "Standard", priceGBP: 175, grantedModules: ["tasks", "calls"], isActive: true }));
  });

  it("a price that isn't a number is refused before it is sent", async () => {
    render(<PlanEditor plan={null} />);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Standard" } });
    fireEvent.change(screen.getByLabelText("Price a month"), { target: { value: "lots" } });
    fireEvent.click(screen.getByRole("button", { name: "Save plan" }));
    expect(await screen.findByText("Write the price in pounds, like 150.")).toBeInTheDocument();
    expect(createPlan).not.toHaveBeenCalled();
  });
});
