import React from "react";
import type { ReactElement, ReactNode } from "react";
import { fireEvent, render as renderBase, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useMutation, useQuery } from "convex/react";
import { getFunctionName } from "convex/server";

import { ToastProvider } from "@/src/context/ToastContext";
import CompanyDataCollectionPage from "./page";
import { monthlyCollectionInterval } from "@/convex/utils/collectionDay";

/**
 * A company's data-collection schedule.
 *
 * The thing worth holding is that this is a *setting the Planner reads*, in
 * the platform's own schedule format: it names no agent and wakes nothing
 * itself. The DataForSEO Planner and Collector each run on their own agent
 * schedule. The first version of this screen wrote its own settings that
 * nothing read; the second named the Collector, so every company's row woke
 * it and nothing woke the Planner.
 */

const render = (ui: ReactElement) =>
  renderBase(ui, {
    wrapper: ({ children }: { children: ReactNode }) => <ToastProvider>{children}</ToastProvider>,
  });

vi.mock("next/navigation", () => ({ useParams: () => ({ id: "company_1" }) }));

vi.mock("next-intl", () => ({
  useTranslations: () => {
    const translate = (key: string, values?: Record<string, unknown>) =>
      values ? `${key}:${Object.values(values).join(",")}` : key;
    translate.rich = (key: string) => key;
    return translate;
  },
}));

function convexPath(reference: unknown) {
  try {
    return getFunctionName(reference as never);
  } catch {
    const maybe = reference as { _path?: unknown };
    return typeof maybe._path === "string" ? maybe._path : "";
  }
}

/** A company's websites as the list reads them: its own, then each competitor under it. */
const ROWS = [
  { _id: "hold_own", displayHost: "ronins.co.uk", againstHost: null, collecting: true, nextRunAt: Date.UTC(2026, 11, 2), refreshIntervalStr: undefined },
  { _id: "hold_rival", displayHost: "pixelfield.co.uk", againstHost: "ronins.co.uk", collecting: true, nextRunAt: Date.UTC(2026, 11, 2), refreshIntervalStr: undefined },
  { _id: "hold_off", displayHost: "quiet.co.uk", againstHost: null, collecting: false, nextRunAt: null, refreshIntervalStr: monthlyCollectionInterval(9) },
];

describe("CompanyDataCollectionPage", () => {
  const saveCompanySchedule = vi.fn();

  function mockQueries({
    schedule = null as unknown,
  } = {}) {
    vi.mocked(useQuery).mockImplementation(((reference: unknown) => {
      const path = convexPath(reference);
      if (path.includes("getCompanyById")) return { _id: "company_1", name: "Ronins Agency" };
      if (path.includes("getCompanySchedule")) return schedule;
      if (path.includes("listCompanyWebsiteRows")) return { rows: ROWS, cut: false };
      return undefined;
    }) as never);
  }

  beforeEach(() => {
    vi.clearAllMocks();
    saveCompanySchedule.mockResolvedValue("schedule_1");

    vi.mocked(useMutation).mockImplementation((reference: unknown) => {
      const path = convexPath(reference);
      if (path.includes("saveCompanySchedule")) return saveCompanySchedule as never;
      return vi.fn() as never;
    });

    mockQueries();
  });

  it("a company with no schedule collects nothing", async () => {
    render(<CompanyDataCollectionPage />);

    expect(await screen.findByRole("switch", { name: "collectionLabel" }))
      .toHaveAttribute("aria-checked", "false");
  });

  it("reflects a schedule the company already has", async () => {
    mockQueries({
      schedule: { _id: "schedule_1", intervalStr: "daily", isActive: true, companyId: "company_1" },
    });
    render(<CompanyDataCollectionPage />);

    expect(await screen.findByRole("switch", { name: "collectionLabel" }))
      .toHaveAttribute("aria-checked", "true");
  });

  it("saves the company's setting and names no agent", async () => {
    // A row naming the Collector was woken by the dispatcher for each company,
    // which sent a queue nothing had filled. The Planner reads this instead.
    render(<CompanyDataCollectionPage />);

    fireEvent.click(await screen.findByRole("switch", { name: "collectionLabel" }));
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      // Only the switch: each website keeps its own day (monthly-collection-plan-2026-11-30.md).
      expect(saveCompanySchedule).toHaveBeenCalledWith({
        companyId: "company_1",
        name: "scheduleName:Ronins Agency",
        isActive: true,
      });
    });
  });

  it("saves a schedule the company already has the same way, switch and all", async () => {
    mockQueries({
      schedule: { _id: "schedule_1", name: "SEO", intervalStr: "daily", isActive: true, companyId: "company_1" },
    });
    render(<CompanyDataCollectionPage />);

    fireEvent.click(await screen.findByRole("switch", { name: "collectionLabel" }));
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(saveCompanySchedule).toHaveBeenCalledWith(
        expect.objectContaining({ companyId: "company_1", isActive: false }),
      );
    });
  });

  it("lists each website on its own day, and each competitor with the website it is collected with", async () => {
    mockQueries({
      schedule: { _id: "schedule_1", intervalStr: monthlyCollectionInterval(2), isActive: true, companyId: "company_1" },
    });
    render(<CompanyDataCollectionPage />);

    expect(await screen.findByRole("link", { name: "ronins.co.uk" })).toHaveAttribute("href", "/admin/companies/company_1/websites/site/hold_own/schedules");
    // No day of its own: its company's.
    expect(screen.getByText("monthlyOnDay:2")).toBeInTheDocument();
    expect(screen.getByText("withWebsite:ronins.co.uk")).toBeInTheDocument();
    expect(screen.getByText("switchedOff")).toBeInTheDocument();
    expect(screen.getByText("websitesNote")).toBeInTheDocument();
    // No Collect now.
    expect(screen.queryByRole("button", { name: /collect now|collectNow/i })).not.toBeInTheDocument();
  });

  it("saves with no DataForSEO agent at all, because the setting starts nothing itself", async () => {
    render(<CompanyDataCollectionPage />);

    fireEvent.click(await screen.findByRole("switch", { name: "collectionLabel" }));
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(saveCompanySchedule).toHaveBeenCalledWith(expect.objectContaining({ isActive: true }));
    });
  });

  it("surfaces a failed save rather than looking successful", async () => {
    saveCompanySchedule.mockRejectedValue(new Error("Unauthorized"));
    render(<CompanyDataCollectionPage />);

    fireEvent.click(await screen.findByRole("switch", { name: "collectionLabel" }));
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Unauthorized|errors\.saveFailed/)).toBeInTheDocument();
    });
    expect(screen.queryByText("saved")).not.toBeInTheDocument();
  });
});
