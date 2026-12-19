import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useMutation, useQuery } from "convex/react";
import { renderWithProviders as render } from "@/src/test/renderWithProviders";
import { AccessLevelProvider } from "@/src/ui/components/screens/AccessLevel";
import SwapModelPage from "./page";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ usePathname: () => "/admin/ai/models/defaults/swap", useSearchParams: () => new URLSearchParams(), useRouter: () => ({ push }) }));

const choices = {
  models: [
    { modelId: "neon", displayName: "Neon", standardInputCostBelow200k: 4, outputResponseCost: 15, isOn: true, canReplace: true },
    { modelId: "hydrogen", displayName: "Hydrogen", standardInputCostBelow200k: 1.5, outputResponseCost: 7.5, isOn: true, canReplace: true },
    { modelId: "helium", displayName: "Helium", standardInputCostBelow200k: 1.5, outputResponseCost: 7.5, isOn: true, canReplace: true },
    { modelId: "chatty", displayName: "Chatty", standardInputCostBelow200k: 1, outputResponseCost: 2, isOn: true, canReplace: true },
    { modelId: "unpriced", displayName: "Unpriced", isOn: true, canReplace: false },
  ],
  uses: [
    { id: "analyst", kind: "agent", modelId: "neon", useCase: "agent", name: "Analyst", canMoveTo: ["hydrogen", "helium"] },
    { id: "acme", kind: "company", modelId: "hydrogen", useCase: "chat", name: "Acme", canMoveTo: ["neon", "helium", "chatty"] },
    { id: "router", kind: "job", modelId: "hydrogen", useCase: "router", canMoveTo: ["neon", "helium"] },
    { id: "chat", kind: "job", modelId: "hydrogen", useCase: "chat", canMoveTo: ["neon", "helium", "chatty"] },
  ],
};

const pick = (label: string, value: string) => fireEvent.change(screen.getByRole("combobox", { name: label }), { target: { value } });
const options = (label: string) => Array.from((screen.getByRole("combobox", { name: label }) as HTMLSelectElement).options).map((option) => option.text);

describe("SwapModelPage", () => {
  const swapModel = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    swapModel.mockResolvedValue({ jobs: 1, companies: 1, agents: 0 });
    vi.mocked(useQuery).mockReturnValue(choices as unknown as ReturnType<typeof useQuery>);
    vi.mocked(useMutation).mockReturnValue(swapModel as unknown as ReturnType<typeof useMutation>);
  });

  it("opens on the model that does the most, and chooses nothing for the reader", () => {
    render(<SwapModelPage />);

    expect(screen.getByRole("combobox", { name: "Swap" })).toHaveValue("hydrogen");
    expect(screen.getByRole("combobox", { name: "For" })).toHaveValue("");
    // Only models in use can be swapped, and only a priced one that can do the work can take over.
    expect(options("Swap")).toEqual(["Hydrogen", "Neon"]);
    expect(options("For")).toEqual(["Choose a model", "Neon", "Helium", "Chatty"]);
    expect(screen.getByText("Chat for Acme")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Swap" })).toBeDisabled();
  });

  it("asks first, then swaps only what's still ticked", async () => {
    render(<SwapModelPage />);
    pick("For", "helium");
    expect(screen.getByText("Both cost $1.50 for a million tokens in and $7.50 for a million out.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("checkbox", { name: "Swap Router" }));
    expect(screen.getByText("No change")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Swap 1 job and 1 company job" }));

    expect(await screen.findByText(/They move to Helium straight away/)).toBeInTheDocument();
    expect(swapModel).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Swap now" }));
    await waitFor(() => expect(swapModel).toHaveBeenCalledWith({ fromModelId: "hydrogen", toModelId: "helium", jobIds: ["chat", "acme"], agentIds: [] }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/admin/ai/models/defaults"));
  });

  it("leaves a job the new model can't do, and says so", () => {
    render(<SwapModelPage />);
    pick("For", "chatty");

    expect(screen.getByText("Can't do this job")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Swap Router" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Swap Router" })).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Swap 1 job and 1 company job" })).toBeEnabled();
  });

  it("lists another model's agents when that model is picked, and drops a choice it can't keep", () => {
    render(<SwapModelPage />);
    pick("For", "neon");
    pick("Swap", "neon");

    expect(screen.getByText("Analyst")).toBeInTheDocument();
    expect(screen.queryByText("Router")).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "For" })).toHaveValue("");
  });

  it("can't turn one yes into a second swap once the first has saved", async () => {
    // The list answers again as soon as the swap is saved, before the page has gone: nothing is left on Neon.
    const { rerender } = render(<SwapModelPage />);
    pick("Swap", "neon");
    pick("For", "helium");
    fireEvent.click(screen.getByRole("button", { name: "Swap 1 agent" }));
    fireEvent.click(await screen.findByRole("button", { name: "Swap now" }));
    await waitFor(() => expect(push).toHaveBeenCalled());

    const after = { ...choices, uses: choices.uses.map((use) => (use.id === "analyst" ? { ...use, modelId: "helium" } : use)) };
    vi.mocked(useQuery).mockReturnValue(after as unknown as ReturnType<typeof useQuery>);
    rerender(<SwapModelPage />);

    expect(screen.getByText("Swap 1 agent?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Swap now" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Swap now" }));
    expect(swapModel).toHaveBeenCalledTimes(1);
    // And the page stays on the model that was picked, rather than turning to Hydrogen.
    expect(screen.getByRole("combobox", { name: "Swap", hidden: true })).toHaveValue("neon");
    expect(screen.getAllByText("Nothing is set to use Neon now.").length).toBeGreaterThan(0);
    expect(screen.queryByText("No job or agent has a model set yet.")).not.toBeInTheDocument();
  });

  it("promises no Undo for a model that's switched off, and opens an agent from its name", async () => {
    const off = { ...choices, models: choices.models.map((model) => (model.modelId === "neon" ? { ...model, isOn: false, canReplace: false } : model)) };
    vi.mocked(useQuery).mockReturnValue(off as unknown as ReturnType<typeof useQuery>);
    render(<SwapModelPage />);
    pick("Swap", "neon");
    pick("For", "helium");
    expect(screen.getByRole("link", { name: "Analyst" })).toHaveAttribute("href", "/admin/agents/analyst");
    fireEvent.click(screen.getByRole("button", { name: "Swap 1 agent" }));
    expect(await screen.findByText("It moves to Helium straight away. To undo this later, Neon and its provider both have to be switched on.")).toBeInTheDocument();
  });

  it("stays on the question and says why when a swap is refused", async () => {
    swapModel.mockRejectedValue(new Error("Nothing ticked uses that model now."));
    render(<SwapModelPage />);
    pick("For", "helium");
    fireEvent.click(screen.getByRole("button", { name: "Swap 2 jobs and 1 company job" }));
    fireEvent.click(await screen.findByRole("button", { name: "Swap now" }));

    expect(await screen.findByText("Nothing ticked uses that model now.")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("gives a read-only viewer the list and no way to swap", () => {
    render(<AccessLevelProvider role="AUDITOR"><SwapModelPage /></AccessLevelProvider>);
    pick("For", "helium");
    expect(screen.queryByRole("button", { name: /^Swap/ })).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Swap Router" })).toBeDisabled();
  });
});
