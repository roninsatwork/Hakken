import { describe, expect, test } from "vitest";
import { renderWithProviders as render, screen } from "@/src/test/renderWithProviders";

import { AssistantLogos } from "./AssistantLogos";

/**
 * The assistants' logos (generative-search-buyer-questions-plan-2026-12-04.md, B4): each a picture named for a screen
 * reader and on hover, in the order given, and an assistant without a logo said in words.
 */
describe("AssistantLogos", () => {
  test("draws each assistant's logo, named, in the order given", () => {
    render(<AssistantLogos engines={["claude", "ai_mode", "chatgpt"]} />);
    expect(screen.getAllByRole("img").map((logo) => logo.getAttribute("aria-label"))).toEqual(["Claude", "Google AI Mode", "ChatGPT"]);
    expect(screen.getByRole("img", { name: "Claude" }).querySelector("title")?.textContent).toBe("Claude");
  });

  test("says the name of an assistant it has no logo for", () => {
    render(<AssistantLogos engines={["copilot"]} />);
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByText("copilot")).toBeInTheDocument();
  });
});
