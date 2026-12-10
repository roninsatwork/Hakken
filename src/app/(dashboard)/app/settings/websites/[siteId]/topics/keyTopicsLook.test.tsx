import { cleanup, fireEvent, renderWithProviders as render, screen, waitFor, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMutation, useQuery } from "convex/react";

import { answerQueries, convexPath } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import { AccessLevelProvider } from "@/src/ui/components/screens/AccessLevel";
import KeyTopicsPage from "./page";
import AddTopicPage from "./add/page";
import TopicPage from "./[topicId]/page";
import TopicsFromWebsitePage from "./website/page";

/**
 * Settings → a website → Key topics, as approved on the canvas on 10 December 2026 ("Yes, build it"; boards in
 * docs/plans/assets/key-topics/). The topics are the nine Anthony called "exactly correct".
 */

const nav = vi.hoisted(() => ({ params: { siteId: "site_1" } as Record<string, string>, push: vi.fn(), replace: vi.fn() }));
vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => "/app/settings/websites/site_1/topics",
  useSearchParams: () => new URLSearchParams(""),
  useRouter: () => nav,
  useParams: () => nav.params,
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());

const PLAN = "key-topics";
const BASE = "/app/settings/websites/site_1/topics";
const FOUND = [
  { name: "AI", covers: "AI consultancy, AI development, automation and chatbots" },
  { name: "Branding", covers: "Brand identity, logos and graphic design" },
  { name: "Ecommerce", covers: "Online shops, Shopify and WooCommerce" },
  { name: "Marketing", covers: "SEO, digital marketing and conversion rate" },
  { name: "Mobile apps", covers: "iPhone and Android apps" },
  { name: "Software", covers: "Bespoke software, web apps, blockchain and support" },
  { name: "Strategy", covers: "Digital strategy, digital products and venture studio" },
  { name: "UX design", covers: "UX design and UX consultancy" },
  { name: "Web design", covers: "Web design, web development, WordPress and Webflow" },
];
const TOPICS = FOUND.map((topic, at) => ({ _id: `topic_${at}`, ...topic }));
const LIST = { topics: TOPICS, limit: 25, allFromWebsite: true, credits: 2 };

const calls = vi.hoisted(() => ({ addKeyTopic: vi.fn(), addFoundTopics: vi.fn(), saveKeyTopic: vi.fn(), joinKeyTopics: vi.fn(), removeKeyTopic: vi.fn(), findMyTopics: vi.fn(), suggestWhatItCovers: vi.fn() }));
function answer(queries: Record<string, unknown>) {
  vi.mocked(useQuery).mockImplementation(answerQueries({ "keyTopics:myKeyTopics": LIST, ...queries }));
}
const as = (role: string, page: React.ReactNode) => <AccessLevelProvider role={role}>{page}</AccessLevelProvider>;

beforeEach(() => {
  vi.mocked(useQuery).mockReset();
  vi.mocked(useMutation).mockReset().mockImplementation(((reference: unknown) => calls[convexPath(reference).split(":")[1] as keyof typeof calls]) as never);
  nav.params = { siteId: "site_1" };
  nav.push.mockReset();
  nav.replace.mockReset();
  window.localStorage.clear();
  for (const call of Object.values(calls)) call.mockReset().mockResolvedValue(null);
  calls.findMyTopics.mockResolvedValue({ press: 1 });
  calls.suggestWhatItCovers.mockResolvedValue({ press: 7 });
});
afterEach(cleanup);

describe("Key topics", () => {
  it("its look: the topics, the two ways to add and a pencil and bin on each", async () => {
    answer({});
    const { container } = render(as("ADMIN", <KeyTopicsPage />));
    await screen.findByText("Brand identity, logos and graphic design");
    await expectApprovedLook(container, PLAN, "Main", "Settings → a website → Key topics");
    expect(screen.getByText("These came from your website. Change any that aren't right.")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Ecommerce"));
    expect(nav.push).toHaveBeenLastCalledWith(`${BASE}/topic_2`);
    fireEvent.click(screen.getByRole("button", { name: "Add a topic" }));
    expect(nav.push).toHaveBeenLastCalledWith(`${BASE}/add`);
    fireEvent.click(screen.getByRole("button", { name: "Add topics from your website" }));
    await waitFor(() => expect(nav.push).toHaveBeenLastCalledWith(`${BASE}/website`));
    expect(calls.findMyTopics).toHaveBeenCalledWith({ siteId: "site_1" });
  });

  it("asks yes or no before it removes one", async () => {
    answer({});
    render(as("ADMIN", <KeyTopicsPage />));
    fireEvent.click(await screen.findByRole("button", { name: "Remove Strategy" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Strategy comes off your topics. Its keywords go into your other topics if they fit. The rest are left out of Topics Compared in Insights.")).toBeInTheDocument();
    expect(calls.removeKeyTopic).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove the topic" }));
    await waitFor(() => expect(calls.removeKeyTopic).toHaveBeenCalledWith({ siteId: "site_1", topicId: "topic_6" }));
  });

  it("says what to do with none to the admin only, as nobody else can add", async () => {
    answer({ "keyTopics:myKeyTopics": { ...LIST, topics: [], allFromWebsite: false } });
    render(as("USER", <KeyTopicsPage />));
    expect(await screen.findByText("No topics yet.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add a topic" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add topics from your website" })).toBeNull();
    cleanup();
    render(as("ADMIN", <KeyTopicsPage />));
    expect(await screen.findByText("No topics yet. Add them from your website or type your own.")).toBeInTheDocument();
  });
});

describe("Add topics from your website", () => {
  const read = { press: 5, status: "DONE", sells: "SERVICE", hasTopics: true, topics: FOUND };

  it("its look: what was found, all ticked, and only the ticked ones are added", async () => {
    answer({ "keyTopics:myFoundTopics": read });
    const { container } = render(as("ADMIN", <TopicsFromWebsitePage />));
    await screen.findByRole("button", { name: "Add 9 topics" });
    await expectApprovedLook(container, PLAN, "Found", "Key topics → Add topics from your website");
    fireEvent.click(screen.getByRole("checkbox", { name: "Add Strategy" }));
    fireEvent.click(screen.getByRole("button", { name: "Add 8 topics" }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith(BASE));
    expect(calls.addFoundTopics).toHaveBeenCalledWith({ siteId: "site_1", press: 5, names: FOUND.map((topic) => topic.name).filter((name) => name !== "Strategy") });
    // Opening the page reads nothing: the button on the list does.
    expect(calls.findMyTopics).not.toHaveBeenCalled();
  });

  it("says it's reading, that nothing is left or that it failed, and goes back to the list with nothing read", async () => {
    answer({ "keyTopics:myFoundTopics": { ...read, status: "READING", topics: [] } });
    const { rerender } = render(as("ADMIN", <TopicsFromWebsitePage />));
    expect(await screen.findByText("Reading your website…")).toBeInTheDocument();
    answer({ "keyTopics:myFoundTopics": { ...read, topics: [] } });
    rerender(as("ADMIN", <TopicsFromWebsitePage />));
    expect(await screen.findByText("Nothing to add. Your topics cover everything on your service pages.")).toBeInTheDocument();
    answer({ "keyTopics:myFoundTopics": { ...read, hasTopics: false, topics: [] } });
    rerender(as("ADMIN", <TopicsFromWebsitePage />));
    expect(await screen.findByText("No topics found on your website. Add your own.")).toBeInTheDocument();
    answer({ "keyTopics:myFoundTopics": { ...read, status: "FAILED", topics: [] } });
    rerender(as("ADMIN", <TopicsFromWebsitePage />));
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await waitFor(() => expect(calls.findMyTopics).toHaveBeenCalledTimes(1));
    answer({ "keyTopics:myFoundTopics": null });
    rerender(as("ADMIN", <TopicsFromWebsitePage />));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith(BASE));
  });
});

describe("a topic's page", () => {
  it("adds one a person types, its title the same while they type", async () => {
    answer({});
    const { container } = render(as("ADMIN", <AddTopicPage />));
    await screen.findByLabelText("Name");
    await expectApprovedLook(container, PLAN, "Add", "Key topics → Add a topic");
    expect(screen.getByRole("button", { name: "Suggest what it covers" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Hosting" } });
    expect(screen.getByRole("heading", { name: "Add a topic" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add the topic" }));
    await waitFor(() => expect(calls.addKeyTopic).toHaveBeenCalledWith({ siteId: "site_1", name: "Hosting", covers: "" }));
    expect(nav.push).toHaveBeenCalledWith(BASE);
  });

  it("fills in what it covers from the website, saves nothing by itself and puts the old words back", async () => {
    nav.params = { siteId: "site_1", topicId: "topic_7" };
    answer({ "keyTopics:mySuggestion": { status: "DONE", name: "UX design", covers: "UX design, UX consultancy and user testing" } });
    const { container } = render(as("ADMIN", <TopicPage />));
    const covers = await screen.findByLabelText("What it covers");
    await expectApprovedLook(container, PLAN, "Topic", "Key topics → a topic");
    fireEvent.click(screen.getByRole("button", { name: "Suggest what it covers" }));
    await waitFor(() => expect(covers).toHaveValue("UX design, UX consultancy and user testing"));
    expect(calls.saveKeyTopic).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Put the old words back" }));
    expect(covers).toHaveValue("UX design and UX consultancy");
  });

  it("says so when the website has nothing about it", async () => {
    nav.params = { siteId: "site_1", topicId: "topic_7" };
    answer({ "keyTopics:mySuggestion": { status: "DONE", name: "UX design", covers: "" } });
    render(as("ADMIN", <TopicPage />));
    fireEvent.click(await screen.findByRole("button", { name: "Suggest what it covers" }));
    expect(await screen.findByText("No page on your website seems to sell UX design. Type what it covers yourself.")).toBeInTheDocument();
    expect(screen.getByLabelText("What it covers")).toHaveValue("UX design and UX consultancy");
  });

  it("joins another to it, saying what happens first", async () => {
    nav.params = { siteId: "site_1", topicId: "topic_8" };
    answer({});
    render(as("ADMIN", <TopicPage />));
    expect(await screen.findByText("Choose a topic to make part of Web design.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("The other topic"), { target: { value: "topic_2" } });
    expect(screen.getByText("Ecommerce becomes part of Web design and comes off your topics.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Join them" }));
    await waitFor(() => expect(calls.joinKeyTopics).toHaveBeenCalledWith({ siteId: "site_1", topicId: "topic_8", otherId: "topic_2" }));
  });

  it("says when the topic has gone", async () => {
    nav.params = { siteId: "site_1", topicId: "topic_gone" };
    answer({});
    render(as("ADMIN", <TopicPage />));
    expect(await screen.findByText("That topic isn't here any more. It may have been removed.")).toBeInTheDocument();
  });
});
