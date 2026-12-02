import { cleanup, fireEvent, renderWithProviders as render, screen, waitFor, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMutation, useQuery } from "convex/react";
import { answerQueries, convexPath } from "@/src/test/siteViewFixtures";
import InvoicesPage from "./page";
import CreditPacksPage from "../credit-packs/page";

/**
 * Admin → Settings → Invoices and Credit packs (plans-and-credit-packs-plan-2026-12-02.md): what goes on each
 * company's invoice for a month, ticked once sent; and the packs, at what a credit comes to.
 */

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
const push = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/settings/invoices",
  useSearchParams: () => new URLSearchParams(""),
  useRouter: () => ({ replace: vi.fn(), push, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({}),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());

const INVOICES = {
  month: "2026-12",
  months: ["2026-12", "2026-11"],
  rows: [
    { companyId: "acme", companyName: "Period House Group", planName: "Standard", planGBP: 150, packGBP: 50, extraGBP: 0, extras: 0, totalGBP: 200, sent: true },
    { companyId: "korda", companyName: "Korda", planName: "Standard", planGBP: 150, packGBP: 25, extraGBP: 25, extras: 1, totalGBP: 200, sent: false },
    { companyId: "nec", companyName: "National Extension College", planName: "Standard", planGBP: 150, packGBP: 0, extraGBP: 0, extras: 0, totalGBP: 150, sent: false },
  ],
};

const PACKS = { packs: [
  { packId: "pack_25", priceGBP: 25, credits: 500, companies: 2 },
  { packId: "pack_50", priceGBP: 50, credits: 1000, companies: 1 },
  { packId: "pack_100", priceGBP: 100, credits: 2000, companies: 0 },
] };

let setSent: ReturnType<typeof vi.fn>;
let savePacks: ReturnType<typeof vi.fn>;

beforeEach(() => {
  push.mockReset();
  vi.mocked(useQuery).mockReset();
  vi.mocked(useQuery).mockImplementation(answerQueries({ "creditPacks:invoicesForMonth": INVOICES, "creditPacks:creditPacksAdmin": PACKS }));
  setSent = vi.fn(async () => null);
  savePacks = vi.fn(async () => null);
  vi.mocked(useMutation).mockImplementation(((reference: unknown) => {
    const name = convexPath(reference);
    if (name.includes("setInvoiceSent")) return setSent;
    if (name.includes("saveCreditPacks")) return savePacks;
    return vi.fn();
  }) as never);
});
afterEach(cleanup);

const rowOf = (name: string) => screen.getAllByRole("row").find((row) => within(row).queryByText(name)) as HTMLElement;

describe("Invoices", () => {
  it("says the month's total, and each company's plan, pack, extras and total on one line", () => {
    render(<InvoicesPage />);
    expect(screen.getByText("£550")).toBeInTheDocument();
    // In the box and in the table's own bar.
    expect(screen.getAllByText("3 companies")).toHaveLength(2);
    const korda = rowOf("Korda");
    expect(within(korda).getAllByText("£25")).toHaveLength(2);
    expect(within(korda).getByText("£200")).toBeInTheDocument();
    expect(within(rowOf("National Extension College")).getByText("No pack")).toBeInTheDocument();
  });

  it("a tick saves that the invoice was sent, without opening the company", async () => {
    render(<InvoicesPage />);
    fireEvent.click(screen.getByLabelText("Invoice sent to Korda"));
    await waitFor(() => expect(setSent).toHaveBeenCalledWith({ companyId: "korda", month: "2026-12", sent: true }));
    expect(push).not.toHaveBeenCalled();
    fireEvent.click(within(rowOf("Korda")).getByRole("link", { name: "Korda" }));
    expect(screen.getByRole("link", { name: "Korda" })).toHaveAttribute("href", "/admin/companies/korda/plan");
  });
});

describe("Credit packs", () => {
  it("shows each pack with what a credit comes to, and saves them in order", async () => {
    render(<CreditPacksPage />);
    expect(await screen.findAllByText(/5p a credit/)).toHaveLength(3);
    const prices = screen.getAllByLabelText("Price");
    fireEvent.change(prices[0], { target: { value: "30" } });
    fireEvent.click(screen.getByRole("button", { name: "Save packs" }));
    await waitFor(() => expect(savePacks).toHaveBeenCalledWith({ packs: [
      { packId: "pack_25", priceGBP: 30, credits: 500 },
      { packId: "pack_50", priceGBP: 50, credits: 1000 },
      { packId: "pack_100", priceGBP: 100, credits: 2000 },
    ] }));
  });
});
