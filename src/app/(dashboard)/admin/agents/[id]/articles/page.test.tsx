import { fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useQuery } from "convex/react";
import { renderWithProviders as render } from "@/src/test/renderWithProviders";
import { answerQueries } from "@/src/test/siteViewFixtures";
import { itBehavesLikeAStandardTableScreen } from "@/src/test/standardTableScreen";
import AgentArticlesPage from "./page";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next-intl", async () => (await import("@/src/test/screenMocks")).nextIntl());
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("next/navigation", async () => ({
  ...(await import("@/src/test/screenMocks")).nextNavigation({ id: "agent123" }),
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));

const ROWS = [
  { kind: "OURS", articleId: "article_1", title: "What topical authority is", fromName: "", words: 1240, state: "LEARNT" },
  { kind: "WEB", articleId: "library_1", title: "Topical authority, explained", fromName: "Example", words: 3412, state: "WAITING" },
];

const withRows = (rows: unknown[] | undefined) => {
  vi.mocked(useQuery).mockImplementation(answerQueries({ "knowledgeTeaching:listTeachingArticles": rows }));
};

/**
 * An agent's Articles page (topical-authority-cheap-plan-2026-12-08.md): the
 * Knowledge articles that teach every agent, the Topical Authority agent's
 * among them, each opening its own page.
 */
describe("An agent's Articles page", () => {
  beforeEach(() => {
    push.mockReset();
    withRows(ROWS);
  });

  describe("as a standard table screen", () => {
    itBehavesLikeAStandardTableScreen({
      renderScreen: () => render(<AgentArticlesPage />),
      withRows,
      sampleRows: ROWS,
      sampleRowText: "What topical authority is",
      emptyText: "admin.teachesAgents.agentPage.empty",
    });
  });

  it("says the articles teach every agent, and lists each with where it stands", () => {
    render(<AgentArticlesPage />);

    expect(screen.getByText("admin.teachesAgents.agentPage.title")).toBeInTheDocument();
    expect(screen.getByText("admin.teachesAgents.agentPage.description")).toBeInTheDocument();
    const ours = screen.getByText("What topical authority is").closest("tr") as HTMLElement;
    expect(within(ours).getByText("admin.knowledgeArticles.from.ours")).toBeInTheDocument();
    expect(within(ours).getByText("admin.teachesAgents.state.LEARNT")).toBeInTheDocument();
    const web = screen.getByText("Topical authority, explained").closest("tr") as HTMLElement;
    expect(within(web).getByText("Example")).toBeInTheDocument();
    expect(within(web).getByText("admin.teachesAgents.state.WAITING").closest("a")).toHaveAttribute("href", "/admin/ai/knowledge/waiting");
  });

  it("opens each article's own page, ours and the web's", () => {
    render(<AgentArticlesPage />);

    expect(screen.getByRole("link", { name: "What topical authority is" })).toHaveAttribute("href", "/admin/content/knowledge/article_1");
    expect(screen.getByRole("link", { name: "Topical authority, explained" })).toHaveAttribute("href", "/admin/content/knowledge/web/library_1");
    fireEvent.click(screen.getByText("3,412"));
    expect(push).toHaveBeenCalledWith("/admin/content/knowledge/web/library_1");
  });
});
