import { act, cleanup, fireEvent, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAction, useMutation, useQuery } from "convex/react";

import { MENU_FEATURE_KEYS } from "@/convex/utils/coreModules";
import { useScreenDay } from "@/src/test/realTime";
import { answerQueries } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import { AccessLevelProvider } from "@/src/ui/components/screens/AccessLevel";
import YourWebsiteLayout from "../layout";
import YourWebsiteSitemapPage from "./page";

/**
 * Settings → a website → Sitemap, as drawn on boards 1 to 4 (docs/plans/assets/sitemap-and-freshness/) and built on 19
 * December 2026: none found, an address that doesn't work, none to give, and found.
 */

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => "/app/settings/websites/site_1/sitemap",
  useSearchParams: () => new URLSearchParams(""),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());

const PLAN = "sitemap-and-freshness";
const NOT_FOUND = { host: "conterra.example", state: "NOT_FOUND", address: null, pages: 0, readDay: "2026-12-18", files: [], failedDay: null, reading: false, collecting: true };
const FOUND = {
  host: "handles.example", state: "FOUND", address: "https://www.handles.example/sitemaps/handles.xml", pages: 5_000, readDay: "2026-11-26", failedDay: null, reading: false, collecting: false,
  files: [
    { name: "handles-1-2.xml", url: "https://www.handles.example/sitemaps/handles-1-2.xml", pages: 5_000, problem: null, cut: true },
    { name: "handles-1-1.xml", url: "https://www.handles.example/sitemaps/handles-1-1.xml", pages: 0, problem: "TOO_LARGE", cut: false },
  ],
};

const calls = vi.hoisted(() => ({ check: vi.fn(), none: vi.fn() }));
const open = (sitemap: object, role = "ADMIN") => {
  vi.mocked(useQuery).mockImplementation(answerQueries({
    "websiteSitemaps:mySitemap": sitemap,
    "websiteSettings:mySiteSettings": { host: (sitemap as { host: string }).host, keyTopics: 0, countries: ["gbr"], classifications: 12, pages: 10_000 },
    "websiteSettings:myWebsites": [],
    "companies:getMyWorkspaceModules": { companyName: "Conterra", enabledModules: [...MENU_FEATURE_KEYS] },
  }));
  return render(<AccessLevelProvider role={role}><YourWebsiteLayout><YourWebsiteSitemapPage /></YourWebsiteLayout></AccessLevelProvider>);
};
const inMenu = () => within(screen.getByRole("navigation", { name: /'s settings$/ })).getByRole("link", { name: /Sitemap/ });
const box = () => screen.getByLabelText("Sitemap address");
const press = async (name: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
};

beforeEach(() => {
  useScreenDay("2026-12-19");
  vi.mocked(useQuery).mockReset();
  calls.check.mockReset().mockResolvedValue("FOUND");
  calls.none.mockReset().mockResolvedValue(null);
  vi.mocked(useAction).mockReset().mockReturnValue(calls.check as never);
  vi.mocked(useMutation).mockReset().mockReturnValue(calls.none as never);
  window.localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Settings → a website → Sitemap", () => {
  it("its look with none found: asks for the address, or to say there isn't one", async () => {
    const { container } = open(NOT_FOUND);
    await expectApprovedLook(container, PLAN, "Main", "Settings → a website → Sitemap, when none is found");
    expect(screen.getByText("No sitemap was found for conterra.example. Add the sitemap's address, or say you don't have one.")).toBeInTheDocument();
    expect(inMenu()).toHaveTextContent("Not found");
    expect(screen.getByRole("button", { name: "Check this address" })).toBeDisabled();
    fireEvent.change(box(), { target: { value: "https://conterra.example/pages.xml" } });
    await press("Check this address");
    expect(calls.check).toHaveBeenCalledWith({ siteId: "site_1", address: "https://conterra.example/pages.xml" });
    await press("We don't have one");
    expect(calls.none).toHaveBeenCalledWith({ siteId: "site_1" });
  });

  it("its look when the address doesn't work, and each reason says what to do", async () => {
    calls.check.mockResolvedValue("NOT_A_SITEMAP");
    const { container } = open(NOT_FOUND);
    fireEvent.change(box(), { target: { value: "https://conterra.example/site-map" } });
    await press("Check this address");
    expect(await screen.findByText("There's no sitemap at that address. Check it and try again.")).toBeInTheDocument();
    await expectApprovedLook(container, PLAN, "Wrong", "Settings → a website → Sitemap, when the address doesn't work");
    for (const [answer, words] of [
      ["OTHER_WEBSITE", "That address is on another website. Use one that's on conterra.example."],
      ["NOT_OPENED", "That address couldn't be opened. Check it and try again."],
      ["TOO_LARGE", "That file is bigger than 50 MB, so it can't be read."],
    ]) {
      calls.check.mockResolvedValue(answer);
      await press("Check this address");
      expect(await screen.findByText(words)).toBeInTheDocument();
    }
    // Typing another takes the fault off.
    fireEvent.change(box(), { target: { value: "https://conterra.example/s.xml" } });
    expect(screen.queryByText("That file is bigger than 50 MB, so it can't be read.")).toBeNull();
  });

  it("its look once they say they don't have one, and the next collection is only promised while it's on", async () => {
    const { container } = open({ ...NOT_FOUND, state: "NONE" });
    await expectApprovedLook(container, PLAN, "None", "Settings → a website → Sitemap, with none to give");
    expect(inMenu()).toHaveTextContent("None");
    expect(screen.getByText("Without a sitemap, your pages have no dates. Your next collection looks for one again.")).toBeInTheDocument();
    await press("Add an address");
    expect(box()).toBeInTheDocument();
    cleanup();
    open({ ...NOT_FOUND, state: "NONE", collecting: false });
    expect(screen.getByText("Without a sitemap, your pages have no dates.")).toBeInTheDocument();
  });

  it("its look when one is found: its address, each file, and any that weren't read", async () => {
    const { container } = open(FOUND);
    await expectApprovedLook(container, PLAN, "Found", "Settings → a website → Sitemap, when one is found");
    expect(inMenu()).toHaveTextContent("5,000");
    expect(box()).toHaveValue("https://www.handles.example/sitemaps/handles.xml");
    expect(screen.getByText("5,000 pages, read on 26 November")).toBeInTheDocument();
    expect(screen.getByText("Only 5,000 pages read")).toBeInTheDocument();
    expect(screen.getByText("Too big to read")).toBeInTheDocument();
    // The same address can be checked again, as that's how new dates come in while its collection is off.
    await press("Check this address");
    expect(calls.check).toHaveBeenCalledWith({ siteId: "site_1", address: FOUND.address });
    expect(screen.queryByRole("button", { name: "We don't have one" })).toBeNull();
  });

  it("says when it's being read, when the website couldn't be reached since, and when nobody has looked", () => {
    open({ ...NOT_FOUND, reading: true });
    expect(screen.getByText("The sitemap is being read. Its files show here once that's done.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "We don't have one" })).toBeDisabled();
    cleanup();
    open({ ...FOUND, failedDay: "2026-12-18" });
    expect(screen.getByText("The sitemap on handles.example couldn't be opened on 18 December. These files were read before then.")).toBeInTheDocument();
    cleanup();
    open({ ...NOT_FOUND, state: "UNREACHABLE" });
    expect(screen.getByText(/^The sitemap on conterra\.example couldn't be opened\./)).toBeInTheDocument();
    cleanup();
    open({ ...NOT_FOUND, state: "NOT_READ", readDay: null });
    expect(screen.getByText(/^Nobody has looked for the sitemap on conterra\.example yet\./)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "We don't have one" })).toBeNull();
  });

  it("shows no buttons to someone who isn't the company's admin, and says who can add it", () => {
    open(NOT_FOUND, "USER");
    expect(screen.getByText("No sitemap was found for conterra.example. An admin in your company can add the sitemap's address.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Check this address|We don't have one/ })).toBeNull();
    expect(box()).toHaveAttribute("readonly");
  });
});
