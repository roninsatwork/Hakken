import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { useSeriesTicks, type SeriesTicksWords } from "./SeriesTicks";

vi.mock("next-intl", () => ({ useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}` }));

const CHANNELS = [{ key: "organic", name: "Organic Search" }, { key: "direct", name: "Direct" }, { key: "email", name: "Email" }];
const WORDS: SeriesTicksWords = { label: "Channels", every: "Every channel", nothing: "Tick a channel to draw its line." };

function Chart({ series = CHANNELS, hidden, words, bars }: { series?: ReadonlyArray<{ key: string; name: string }>; hidden?: readonly string[]; words?: SeriesTicksWords; bars?: boolean }) {
  const { shown, menu, nothing } = useSeriesTicks(series, { hidden, words, bars });
  return <div>{menu}{nothing ?? <p data-testid="chart">{shown.map((one) => one.name).join(", ")}</p>}</div>;
}

const drawn = () => screen.getByTestId("chart").textContent;
const open = (name: RegExp) => fireEvent.click(screen.getByRole("button", { name }));

/** A chart's lines are picked in one drop-down, never a row of tick boxes (Anthony, 18 December 2026). */
describe("useSeriesTicks", () => {
  test("no tick box shows until the menu is open, and every line is drawn to start", () => {
    render(<Chart words={WORDS} />);
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(drawn()).toBe("Organic Search, Direct, Email");
    expect(screen.getByRole("button", { name: /Channels/ })).toHaveTextContent("Every channel");
    open(/Channels/);
    expect(screen.getAllByRole("checkbox")).toHaveLength(3);
    fireEvent.click(screen.getByRole("checkbox", { name: "Direct" }));
    expect(drawn()).toBe("Organic Search, Email");
  });

  test("one line alone is two presses, and with none ticked it says what to tick", () => {
    render(<Chart words={WORDS} />);
    open(/Channels/);
    fireEvent.click(screen.getByRole("button", { name: "ui.tickSelect.deselectAll" }));
    expect(screen.queryByTestId("chart")).toBeNull();
    expect(screen.getByText("Tick a channel to draw its line.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "Email" }));
    expect(drawn()).toBe("Email");
  });

  test("one line has nothing to choose, so no menu; nor has none", () => {
    const { rerender } = render(<Chart series={CHANNELS.slice(0, 1)} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(drawn()).toBe("Organic Search");
    rerender(<Chart series={[]} />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  test("a line off at first is in the menu unticked, and off again when what's off at first changes", () => {
    const { rerender } = render(<Chart hidden={["email"]} bars />);
    expect(drawn()).toBe("Organic Search, Direct");
    open(/ui\.seriesTicks\.show/);
    fireEvent.click(screen.getByRole("checkbox", { name: "Email" }));
    expect(drawn()).toBe("Organic Search, Direct, Email");
    rerender(<Chart hidden={[]} bars />);
    rerender(<Chart hidden={["email"]} bars />);
    expect(drawn()).toBe("Organic Search, Direct");
  });

  test("a line left out stays out when another menu swaps the lines and swaps them back", () => {
    const { rerender } = render(<Chart words={WORDS} />);
    open(/Channels/);
    fireEvent.click(screen.getByRole("checkbox", { name: "Direct" }));
    rerender(<Chart words={WORDS} series={[{ key: "mobile", name: "Mobile" }, { key: "desktop", name: "Desktop" }]} />);
    expect(drawn()).toBe("Mobile, Desktop");
    rerender(<Chart words={WORDS} />);
    expect(drawn()).toBe("Organic Search, Email");
  });
});
