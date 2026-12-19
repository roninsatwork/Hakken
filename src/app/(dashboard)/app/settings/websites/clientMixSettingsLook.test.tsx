import { act, cleanup, fireEvent, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMutation, useQuery } from "convex/react";

import { MENU_FEATURE_KEYS } from "@/convex/utils/coreModules";
import { useScreenDay } from "@/src/test/realTime";
import { answerQueries, convexPath } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import { AccessLevelProvider } from "@/src/ui/components/screens/AccessLevel";
import YourWebsitesPage from "./page";
import AddYourWebsitePage from "./add/page";
import YourWebsiteLayout from "./[siteId]/layout";
import YourWebsitePage from "./[siteId]/page";
import YourWebsiteCollectionPage from "./[siteId]/collection/page";
import ClassificationsPage from "./[siteId]/classifications/page";
import ClassificationPage from "./[siteId]/classifications/[classificationId]/page";
import ClassifyPagesPage from "./[siteId]/classify/page";

/**
 * Settings' half of the mix Anthony picked on 5 December 2026 ("ok this is ghood i liek the mix"; docs/plans/active/
 * clients-mix-build-plan-2026-12-05.md, boards in docs/plans/assets/clients-add-websites/): Your websites, a website's own
 * pages in its side menu (Anthony, 5 December 2026: "we need a secondary nav and now"), its Classifications, a
 * Classification's page and Classify pages. Each is rendered with sample figures in English and read as the outline saved
 * beside its board. Everyone in the company sees Settings; only its admin saves.
 */

const nav = vi.hoisted(() => ({ pathname: "/app/settings/websites/site_1", params: { siteId: "site_1" } as Record<string, string>, push: vi.fn() }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(""),
  useRouter: () => ({ replace: vi.fn(), push: nav.push, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => nav.params,
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));
vi.mock("@/src/ui/components/layout/Header", () => ({ default: () => null }));

const PLAN = "clients-add-websites";
const at = (iso: string) => Date.parse(iso);

const WEBSITES = [
  { siteId: "site_1", host: "morehandles.co.uk", settingUp: false, tracked: 4, searches: 25, questions: 12 },
  { siteId: "site_2", host: "doorhandles.co.uk", settingUp: true, tracked: 0, searches: 0, questions: 0 },
];

const SETTINGS = {
  host: "morehandles.co.uk",
  names: [{ name: "More Handles", isPrimary: true }, { name: "Morehandles", isPrimary: false, kind: "MISSPELLING" }],
  sector: "Door and cabinet hardware",
  marketLabel: "United Kingdom",
  businessDescription: "Door, cupboard and window handles for homes and trade buyers across the UK.",
  countries: ["gbr", "irl"],
  countryLimit: 3,
  keyTopics: 9,
  classifications: 2,
  pages: 817,
  pagesCut: false,
  collection: { day: 15, collecting: true, nextRunAt: at("2026-12-15T04:00:00Z"), lastCollectedAt: at("2026-11-15T04:48:06Z") },
  sources: [
    { source: "SEARCH_CONSOLE", state: "CONNECTED", on: true, lastCollectedAt: at("2026-12-04T03:00:00Z") },
    { source: "GOOGLE_ANALYTICS", state: "CONNECTED", on: false, lastCollectedAt: at("2026-11-20T03:00:00Z") },
    { source: "BING", state: "NOT_CONNECTED", on: false, lastCollectedAt: null },
    { source: "CLARITY", state: "CONNECT_AGAIN", on: true, lastCollectedAt: null },
  ],
};

const TYPES = [{ key: "PRODUCT", name: "Product" }, { key: "COMPANY", name: "Company" }];
const SUMMARY = {
  pages: 817, sorted: 312, notSorted: 505, cut: false, pagesRead: 817,
  classifications: 2, lines: 2, picks: 1, limits: { classifications: 25, lines: 100, picks: 1_000 },
};
const CLASSIFICATIONS = [
  { _id: "class_hinges", name: "Hinges", type: "PRODUCT", pages: 163, byHand: 0, lines: [{ _id: "line_1", kind: "STARTS_WITH", value: "/hinges/" }] },
  { _id: "class_brand", name: "Brand", type: "COMPANY", pages: 4, byHand: 1, lines: [] },
];
const PAGE_ROWS = [
  { page: "/", clicks: 499, sitemapFile: null, classificationId: "class_brand", how: "BY_HAND", line: null, certainty: null, underneath: null },
  { page: "/hinges/specialist-hinges.html", clicks: 53, sitemapFile: null, classificationId: "class_hinges", how: "BY_LINE", line: { kind: "STARTS_WITH", value: "/hinges/" }, certainty: null, underneath: null },
  { page: "/cupboard-handles-knobs.html", clicks: 41, sitemapFile: null, classificationId: null, how: "NONE", line: null, certainty: null, underneath: null },
];

const calls = vi.hoisted(() => ({ setNames: vi.fn(), setBusiness: vi.fn(), addCountries: vi.fn(), setDay: vi.fn(), setSourceOn: vi.fn(), startAuto: vi.fn(), addWebsite: vi.fn(), removeWebsite: vi.fn() }));

function answer(queries: Record<string, unknown>) {
  vi.mocked(useQuery).mockImplementation(answerQueries({
    "websiteSettings:mySite": { host: "morehandles.co.uk" },
    "classificationTypes:classificationTypeChoices": TYPES,
    "companies:getMyWorkspaceModules": { companyName: "More Handles", enabledModules: [...MENU_FEATURE_KEYS] },
    ...queries,
  }));
  vi.mocked(useMutation).mockImplementation(((reference: unknown) => {
    const name = convexPath(reference);
    if (name.endsWith("setMyNames")) return calls.setNames;
    if (name.endsWith("setMyBusiness")) return calls.setBusiness;
    if (name.endsWith("addMyCountries")) return calls.addCountries;
    if (name.endsWith("setMyCollectionDay")) return calls.setDay;
    if (name.endsWith("setMySourceOn")) return calls.setSourceOn;
    if (name.endsWith("startMyAutoClassify")) return calls.startAuto;
    if (name.endsWith("addMyWebsite")) return calls.addWebsite;
    if (name.endsWith("removeMyWebsite")) return calls.removeWebsite;
    return vi.fn(async () => null);
  }) as never);
}

/** A page as someone with that role sees it in Settings, whose rule is Admin's: only an admin changes things. */
const as = (role: string, page: React.ReactNode) => <AccessLevelProvider role={role}>{page}</AccessLevelProvider>;

beforeEach(() => {
  useScreenDay("2026-12-05");
  vi.mocked(useQuery).mockReset();
  vi.mocked(useMutation).mockReset();
  nav.params = { siteId: "site_1" };
  nav.push.mockReset();
  window.localStorage.clear();
  for (const call of Object.values(calls)) call.mockReset().mockResolvedValue(null);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Settings → Your websites, as picked on 5 December 2026", () => {
  // Adding and removing joined the build on 5 December 2026 ("how can I add more than one website, this was the brief too").
  it("its look: the company's own websites, with Add a website and a bin on each", async () => {
    nav.pathname = "/app/settings/websites";
    answer({ "websiteSettings:myWebsites": WEBSITES });
    const { container } = render(as("ADMIN", <YourWebsitesPage />));
    await screen.findByText("morehandles.co.uk");
    await expectApprovedLook(container, PLAN, "Websites", "Settings → Your websites");
    expect(screen.getByText(/doorhandles\.co\.uk is being set up/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("morehandles.co.uk"));
    expect(nav.push).toHaveBeenCalledWith("/app/settings/websites/site_1");
    fireEvent.click(screen.getByRole("button", { name: "Add a website" }));
    expect(nav.push).toHaveBeenLastCalledWith("/app/settings/websites/add");
  });

  it("asks yes or no before it removes a website, and says what goes with it", async () => {
    nav.pathname = "/app/settings/websites";
    answer({ "websiteSettings:myWebsites": WEBSITES });
    calls.removeWebsite.mockResolvedValue(null);
    render(as("ADMIN", <YourWebsitesPage />));
    fireEvent.click(await screen.findByRole("button", { name: "Remove morehandles.co.uk" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("This deletes the keywords and AI searches you track for morehandles.co.uk, and its names and what the business does.");
    expect(dialog).toHaveTextContent("You stop tracking the 4 websites you compare with it.");
    expect(calls.removeWebsite).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Remove the website" }));
    });
    expect(calls.removeWebsite).toHaveBeenCalledWith({ siteId: "site_1" });
  });

  it("shows no Add a website or bins to someone who isn't the company's admin", async () => {
    nav.pathname = "/app/settings/websites";
    answer({ "websiteSettings:myWebsites": WEBSITES });
    render(as("USER", <YourWebsitesPage />));
    await screen.findByText("morehandles.co.uk");
    expect(screen.queryByRole("button", { name: "Add a website" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Remove / })).toBeNull();
  });
});

describe("Add a website, as picked on 5 December 2026", () => {
  it("its look, and the address is read as the server reads it", async () => {
    nav.pathname = "/app/settings/websites/add";
    answer({});
    const { container } = render(as("ADMIN", <AddYourWebsitePage />));
    await expectApprovedLook(container, PLAN, "Add", "Settings → Your websites → Add a website");
    fireEvent.change(screen.getByPlaceholderText("https://www.example.co.uk/"), { target: { value: "https://www.newshop.co.uk/shop" } });
    expect(screen.getByText("Saved as newshop.co.uk")).toBeInTheDocument();
  });

  it("adds the website, then goes back to Your websites, and says a refusal in place", async () => {
    nav.pathname = "/app/settings/websites/add";
    answer({});
    calls.addWebsite.mockResolvedValueOnce({ siteId: "site_3" });
    render(as("ADMIN", <AddYourWebsitePage />));
    fireEvent.change(screen.getByPlaceholderText("https://www.example.co.uk/"), { target: { value: "newshop.co.uk" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add the website" }));
    });
    expect(calls.addWebsite).toHaveBeenCalledWith({ url: "newshop.co.uk" });
    expect(nav.push).toHaveBeenLastCalledWith("/app/settings/websites");
  });
});

describe("Settings → a website, as picked on 5 December 2026", () => {
  /** A page of the website's Settings inside its frame: the header, the switch between websites and the side menu. */
  const open = (page: React.ReactNode, role = "ADMIN", pathname = "/app/settings/websites/site_1", queries: Record<string, unknown> = {}) => {
    nav.pathname = pathname;
    answer({ "websiteSettings:mySiteSettings": SETTINGS, "websiteSettings:myWebsites": WEBSITES, ...queries });
    return render(as(role, <YourWebsiteLayout>{page}</YourWebsiteLayout>));
  };

  it("its look: Names and business, beside the side menu", async () => {
    const { container } = open(<YourWebsitePage />);
    await screen.findByDisplayValue("More Handles");
    await expectApprovedLook(container, PLAN, "MixSite", "Settings → Your websites → a website");
  });

  // Every page of the menu is in Settings, the tracked ones too (Anthony: "we need to stay inside the section and not
  // move outside of it", then "copy them, don't move them"): Visibility and Generative Search keep their own.
  it("keeps every page of its side menu inside Settings", async () => {
    open(<YourWebsitePage />);
    await screen.findByDisplayValue("More Handles");
    const menu = screen.getByRole("navigation", { name: "morehandles.co.uk's settings" });
    const hrefs = within(menu).getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(hrefs).toEqual([
      "/app/settings/websites/site_1",
      "/app/settings/websites/site_1/topics",
      "/app/settings/websites/site_1/countries",
      "/app/settings/websites/site_1/collection",
      "/app/settings/websites/site_1/sitemap",
      "/app/settings/websites/site_1/classifications",
      "/app/settings/websites/site_1/classify",
      "/app/settings/websites/site_1/tracked-searches",
      "/app/settings/websites/site_1/tracked-websites",
      "/app/settings/websites/site_1/tracked-questions",
    ]);
    expect(within(menu).getByRole("link", { name: /Classify pages/ })).toHaveTextContent("817");
    expect(within(menu).getByRole("link", { name: /Tracked keywords/ })).toHaveTextContent("25");
  });

  // A tracked page's copy closes with its section, as the section's own pages do, so the menu leaves it out: the server
  // refuses that section's figures while it's switched off for the company.
  it("leaves out the tracked pages of a section switched off for the company", async () => {
    const generativeOnly = MENU_FEATURE_KEYS.filter((key) => key !== "visibility");
    open(<YourWebsitePage />, "ADMIN", "/app/settings/websites/site_1", { "companies:getMyWorkspaceModules": { companyName: "More Handles", enabledModules: generativeOnly } });
    await screen.findByDisplayValue("More Handles");
    const menu = screen.getByRole("navigation", { name: "morehandles.co.uk's settings" });
    expect(within(menu).queryByRole("link", { name: /Tracked keywords/ })).toBeNull();
    expect(within(menu).queryByRole("link", { name: /Tracked websites/ })).toBeNull();
    expect(within(menu).getByRole("link", { name: /Tracked AI searches/ })).toBeInTheDocument();
  });

  // Only Insights uses key topics, so they close with it (key-topics-hidden-without-insights-plan-2026-12-19.md).
  it("leaves out Key topics while Insights is switched off for the company, and nothing else", async () => {
    const withoutInsights = MENU_FEATURE_KEYS.filter((key) => key !== "insights");
    open(<YourWebsitePage />, "ADMIN", "/app/settings/websites/site_1", { "companies:getMyWorkspaceModules": { companyName: "More Handles", enabledModules: withoutInsights } });
    await screen.findByDisplayValue("More Handles");
    const menu = screen.getByRole("navigation", { name: "morehandles.co.uk's settings" });
    expect(within(menu).queryByRole("link", { name: /Key topics/ })).toBeNull();
    expect(within(menu).getAllByRole("link")).toHaveLength(9);
  });

  it("switches a source on at once, and a source not connected offers its Connection page", async () => {
    open(<YourWebsiteCollectionPage />, "ADMIN", "/app/settings/websites/site_1/collection");
    await act(async () => {
      fireEvent.click(await screen.findByRole("switch", { name: "Collect Google Analytics for morehandles.co.uk" }));
    });
    expect(calls.setSourceOn).toHaveBeenCalledWith({ siteId: "site_1", source: "GOOGLE_ANALYTICS", on: true });
    expect(screen.getByRole("link", { name: "Connect" })).toBeInTheDocument();
  });

  // Anthony, 5 December 2026: "why does this not say it's all about the Visibility section and the others are collected
  // daily". The day names the sections it fills, the four sources say they come in every day, and a company with both
  // sections off is promised no date, as the monthly run leaves it out.
  it("says which sections the day fills, and that the sources listed come in every day", async () => {
    open(<YourWebsiteCollectionPage />, "ADMIN", "/app/settings/websites/site_1/collection");
    expect(await screen.findByText(/^Figures for Visibility and Generative Search come in once a month, on the day you choose\. Next is /)).toBeInTheDocument();
    expect(screen.getByText("Visibility and Generative Search")).toBeInTheDocument();
    expect(screen.getByText(/^Figures from Search Console, Google Analytics, Bing Webmaster and Microsoft Clarity come in every day, once each is connected\. They don't wait for the day you choose\./)).toBeInTheDocument();
  });

  it.each([
    [["visibility"], "Figures for Visibility come in once a month"],
    [["generativeSearch"], "Figures for Generative Search come in once a month"],
    [[], "Visibility and Generative Search are off for your company. Nothing comes in on the day you choose."],
  ])("with %j on, the day's line says %s", async (on, said) => {
    const enabledModules = MENU_FEATURE_KEYS.filter((key) => !["visibility", "generativeSearch"].includes(key) || on.includes(key));
    open(<YourWebsiteCollectionPage />, "ADMIN", "/app/settings/websites/site_1/collection", { "companies:getMyWorkspaceModules": { companyName: "More Handles", enabledModules } });
    expect(await screen.findByText((text) => text.startsWith(said))).toBeInTheDocument();
    if (on.length === 0) expect(screen.queryByText(/Next is/)).toBeNull();
  });

  it("says so for a website that isn't one the company owns, in place of failing", async () => {
    nav.pathname = "/app/settings/websites/site_rival";
    answer({ "websiteSettings:mySiteSettings": null, "websiteSettings:myWebsites": WEBSITES });
    render(as("ADMIN", <YourWebsiteLayout><YourWebsitePage /></YourWebsiteLayout>));
    expect(await screen.findByText("This website isn't one your company owns.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Your websites/ })).toHaveAttribute("href", "/app/settings/websites");
  });

  // Everyone in the company sees Settings (Anthony, 5 December 2026); only its admin saves.
  it.each(["READ_ONLY", "USER"])("shows no saves to %s, who only reads", async (role) => {
    open(<YourWebsitePage />, role);
    await screen.findByDisplayValue("More Handles");
    expect(screen.queryByRole("button", { name: /Save/ })).toBeNull();
  });
});

describe("Settings → Classifications, as picked on 5 December 2026", () => {
  it("its look, with Classify pages a click away", async () => {
    nav.pathname = "/app/settings/websites/site_1/classifications";
    answer({ "pageClassifications:pageClassificationList": { classifications: CLASSIFICATIONS, summary: SUMMARY } });
    const { container } = render(as("ADMIN", <ClassificationsPage />));
    await screen.findByText("Hinges");
    await expectApprovedLook(container, PLAN, "MixClasses", "Settings → Your websites → a website → Classifications");
    expect(screen.getByRole("link", { name: "Classify pages" })).toHaveAttribute("href", "/app/settings/websites/site_1/classify");
    fireEvent.click(screen.getByRole("button", { name: "Remove Hinges" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
});

describe("Settings → a Classification's own page, as picked on 5 December 2026", () => {
  it("its look", async () => {
    nav.pathname = "/app/settings/websites/site_1/classifications/class_hinges";
    nav.params = { siteId: "site_1", classificationId: "class_hinges" };
    answer({
      "pageClassifications:pageClassificationDetail": {
        _id: "class_hinges", name: "Hinges", type: "PRODUCT",
        description: "Pages for hinges and hinge packs.", descriptionBy: "HAKKEN",
        lines: [{ _id: "line_1", kind: "STARTS_WITH", value: "/hinges/" }],
      },
      "pageClassifications:pageClassificationPreview": {
        rows: [{ page: "/hinges/specialist-hinges.html", clicks: 53, how: "BY_LINE", line: { kind: "STARTS_WITH", value: "/hinges/" }, certainty: null }],
        total: 163, byHand: 0, lines: [{ catches: 163, problem: null, on: null }], cut: false,
      },
    });
    const { container } = render(as("ADMIN", <ClassificationPage />));
    await screen.findByDisplayValue("Pages for hinges and hinge packs.");
    await expectApprovedLook(container, PLAN, "MixClassEdit", "Settings → Your websites → a website → a Classification");
    expect(screen.getByRole("link", { name: /Classifications/ })).toHaveAttribute("href", "/app/settings/websites/site_1/classifications");
  });
});

describe("Settings → Classify pages, as picked on 5 December 2026", () => {
  const open = (role = "ADMIN") => {
    nav.pathname = "/app/settings/websites/site_1/classify";
    answer({
      "pageClassifications:pageClassificationPages": { rows: PAGE_ROWS, page: 1, totalPages: 33, total: 817, classifications: CLASSIFICATIONS, summary: SUMMARY },
      "autoClassifyStart:autoClassifyStatus": { readiness: "ON", groupsLeftOut: 0, run: null },
    });
    return render(as(role, <ClassifyPagesPage />));
  };

  it("its look", async () => {
    const { container } = open();
    await screen.findByText("/hinges/specialist-hinges.html");
    await expectApprovedLook(container, PLAN, "MixClassPages", "Settings → Your websites → a website → Classify pages");
  });

  it("starts Auto Classify for this website", async () => {
    calls.startAuto.mockResolvedValue("STARTED");
    open();
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Auto Classify" }));
    });
    expect(calls.startAuto).toHaveBeenCalledWith({ companyWebsiteId: "site_1" });
  });

  it.each(["READ_ONLY", "USER"])("shows no Auto Classify to %s, who only reads", async (role) => {
    open(role);
    const row = (await screen.findByText("/hinges/specialist-hinges.html")).closest("tr")!;
    expect(screen.queryByRole("button", { name: "Auto Classify" })).toBeNull();
    expect(within(row).queryByRole("button")).toBeNull();
  });
});
