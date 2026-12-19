import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithProviders as render } from "@/src/test/renderWithProviders";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useMutation, useQuery } from "convex/react";
import { getFunctionName } from "convex/server";
import AIModelDefaultsPage from "./page";

// The screen reads the configured platform name, so copy is branded per
// deployment rather than carrying a hardcoded product name.
vi.mock("@/src/context/SystemSettingsContext", () => ({
  useSystemSettings: () => ({ platformName: "Acme Copilot" }),
}));


const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  usePathname: vi.fn(() => "/admin/ai/models/defaults"),
  useRouter: () => ({ push }),
  useSearchParams: vi.fn(() => new URLSearchParams()),
}));

const models = [
  {
    _id: "model_1",
    modelId: "chat-model",
    providerKey: "openai",
    displayName: "Chat Model",
    friendlyName: "Chat",
    isEnabled: true,
    supportedUseCases: ["chat"],
    // Rates are stored per million tokens, which is how the provider publishes
    // them and how `calculateModelCostUsd` applies them. This fixture used to
    // hold per-token figures, which is the misreading that made the screen show
    // a rate a million times too big.
    standardInputCostBelow200k: 0.5,
    outputResponseCost: 1.5,
  },
];

const providers = [
  {
    _id: "provider_1",
    providerKey: "openai",
    displayName: "OpenAI",
  },
];

const defaults = {
  defaults: [
    {
      useCase: "chat",
      default: { modelId: "chat-model" },
    },
    {
      // Set to a model that cannot do this job — the state "Apply to every job"
      // used to create, and that a later sync can also produce.
      useCase: "router",
      default: { modelId: "chat-model" },
    },
  ],
};

function getConvexPath(functionReference: unknown) {
  try {
    return getFunctionName(functionReference as never);
  } catch {
    const maybeReference = functionReference as { _path?: unknown; name?: unknown };
    return typeof maybeReference._path === "string" ? maybeReference._path : typeof maybeReference.name === "string" ? maybeReference.name : "";
  }
}

describe("AIModelDefaultsPage", () => {
  const setGlobalModelDefault = vi.fn();
  const clearGlobalModelDefault = vi.fn();
  const undoModelSwap = vi.fn();
  let lastSwap: unknown = null;

  beforeEach(() => {
    vi.clearAllMocks();
    lastSwap = null;
    vi.mocked(useQuery).mockImplementation((...args: Parameters<typeof useQuery>) => {
      const queryFn = args[0];
      const path = getConvexPath(queryFn);
      // The screen now asks for models that can actually be chosen, rather than
      // reading the whole catalogue and filtering in the browser.
      if (path.includes("getModelPickerOptions")) return models as unknown as ReturnType<typeof useQuery>;
      if (path.includes("getProviders")) return providers as unknown as ReturnType<typeof useQuery>;
      if (path.includes("getLastModelSwap")) return lastSwap as ReturnType<typeof useQuery>;
      return defaults as unknown as ReturnType<typeof useQuery>;
    });
    vi.mocked(useMutation).mockImplementation((mutationFn: Parameters<typeof useMutation>[0]) => {
      const path = getConvexPath(mutationFn);
      if (path.includes("clearGlobalModelDefault")) return clearGlobalModelDefault as unknown as ReturnType<typeof useMutation>;
      if (path.includes("undoModelSwap")) return undoModelSwap as unknown as ReturnType<typeof useMutation>;
      return setGlobalModelDefault as unknown as ReturnType<typeof useMutation>;
    });
    setGlobalModelDefault.mockResolvedValue(undefined);
    clearGlobalModelDefault.mockResolvedValue(undefined);
    undoModelSwap.mockResolvedValue({ jobs: 1, companies: 0, agents: 0 });
  });


  it("says what each job does behind its (i), and prices the choice in two columns", () => {
    render(<AIModelDefaultsPage />);

    fireEvent.focus(screen.getByRole("button", { name: "What Router does" }));
    expect(screen.getByText(/Deciding which model or skill should handle a request/)).toBeInTheDocument();

    // Both fixture rows point at the same model, so both show its price.
    expect(screen.getAllByText("$0.50")).toHaveLength(2);
    expect(screen.getAllByText("$1.50")).toHaveLength(2);
    expect(screen.getByText(/Prices are for a million tokens/)).toBeInTheDocument();
  });

  it("renders platform defaults without provider cards or catalogue filters", async () => {
    render(<AIModelDefaultsPage />);

    expect(screen.getByText("Model defaults")).toBeInTheDocument();
    expect(screen.getByText("Chat")).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Search model names or IDs...")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sync" })).not.toBeInTheDocument();

    fireEvent.change(screen.getAllByRole("combobox")[0], { target: { value: "chat-model" } });

    await waitFor(() => {
      expect(setGlobalModelDefault).toHaveBeenCalledWith({ useCase: "chat", modelId: "chat-model" });
    });
  });

  /**
   * A default set to a model this row cannot offer must still be visible.
   *
   * "Apply to every job" used to write all ten rows without checking, and a
   * sync can narrow a model's supported jobs later. Either way the dropdown's
   * value then matched no option, so the browser displayed the *first* one —
   * "No platform default" — beside a price for the default that did exist. The
   * screen contradicted itself, and touching the row fired a change with an
   * empty value and cleared the setting.
   */
  it("shows a default the row would not otherwise offer, and says it cannot do the job", () => {
    render(<AIModelDefaultsPage />);

    // The fixture's chat model supports chat only, and the Router row has it set.
    const routerSelect = screen.getAllByRole("combobox")[1];
    expect((routerSelect as HTMLSelectElement).value).toBe("chat-model");

    expect(screen.getByRole("option", { name: /can't do this job/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "This model is switched off or can't do this job" })).toBeInTheDocument();
  });

  it("names a default whose model is switched off, rather than saying there's none", () => {
    defaults.defaults.push({ useCase: "title", default: { modelId: "gone", model: { displayName: "Gone Model" } } } as never);
    try {
      render(<AIModelDefaultsPage />);
      expect(screen.getByRole("combobox", { name: "Model for Title" })).toHaveDisplayValue("Gone Model (switched off)");
    } finally {
      defaults.defaults.pop();
    }
  });

  it("opens the swap from its one main button, with no swap to undo", () => {
    render(<AIModelDefaultsPage />);

    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Swap a model" }));
    expect(push).toHaveBeenCalledWith("/admin/ai/models/defaults/swap");
  });

  it("offers no Undo while the old model is switched off, and says why", () => {
    lastSwap = { id: "swap_1", from: "Old Model", to: "New Model", stillThere: { jobs: 1, companies: 0, agents: 0 }, canUndo: false };
    render(<AIModelDefaultsPage />);
    expect(screen.getByText("1 job now uses New Model. To undo this, Old Model and its provider both have to be switched on.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
  });

  it("says what the last swap moved, and puts it back", async () => {
    lastSwap = { id: "swap_1", from: "Old Model", to: "New Model", stillThere: { jobs: 9, companies: 1, agents: 5 }, canUndo: true };
    const { rerender } = render(<AIModelDefaultsPage />);
    expect(screen.getByText("9 jobs, 1 company job and 5 agents now use New Model.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(undoModelSwap).toHaveBeenCalledWith({ id: "swap_1" }));

    // Once it's back there's no swap left to undo, and the page says what came back.
    lastSwap = null;
    rerender(<AIModelDefaultsPage />);
    expect(await screen.findByText("1 job is back on Old Model.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
  });
});
