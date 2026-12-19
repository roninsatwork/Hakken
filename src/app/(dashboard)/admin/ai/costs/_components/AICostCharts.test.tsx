import React from "react";
import { screen } from "@testing-library/react";
import { renderWithProviders as render } from "@/src/test/renderWithProviders";
import { describe, expect, it, vi } from "vitest";
import { AICostDistributionCharts } from "./AICostDistributionCharts";
import { AICostTimelineChart } from "./AICostTimelineChart";
import type { Translate } from "./types";

vi.mock("framer-motion", () => ({
  motion: new Proxy(
    {},
    {
      get: (_target, tag: string) => {
        const MotionComponent = React.forwardRef<HTMLElement, React.HTMLAttributes<HTMLElement>>(({ children, ...props }, ref) =>
          React.createElement(tag, { ...props, ref }, children)
        );
        MotionComponent.displayName = `MotionMock(${tag})`;
        return MotionComponent;
      },
    }
  ),
  // renderWithProviders mounts the toast viewport, which animates with
  // AnimatePresence — the mock passes it through.
  AnimatePresence: ({ children }: { children?: React.ReactNode }) => children,
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }), usePathname: () => "/admin/ai/costs", useSearchParams: () => new URLSearchParams() }));

vi.mock("@/src/ui/components/charts/ChartExportWrapper", () => ({
  default: ({ children, exportName }: { children: React.ReactNode; exportName: string }) => (
    <div data-export-name={exportName}>{children}</div>
  ),
}));

vi.mock("recharts", () => {
  const Shell = ({ children, data, dataKey, name }: { children?: React.ReactNode; data?: unknown[]; dataKey?: string; name?: string }) => {
    const visibleChildren = React.Children.toArray(children).filter(
      (child) => !React.isValidElement(child) || typeof child.type !== "string" || !["defs", "linearGradient", "stop"].includes(child.type)
    );

    return (
      <div data-count={data?.length ?? 0} data-key={dataKey} data-name={name}>
        {visibleChildren}
      </div>
    );
  };

  return {
    // What the Google updates drawn on the chart read of it (`DatedChart`), never reached while their drop-down is off.
    DefaultLegendContent: Shell,
    DefaultZIndexes: { grid: 0, activeDot: 0 },
    ZIndexLayer: Shell,
    useChartWidth: () => undefined,
    usePlotArea: () => undefined,
    useXAxisScale: () => undefined,
    Area: Shell,
    AreaChart: Shell,
    Bar: Shell,
    BarChart: Shell,
    CartesianGrid: Shell,
    Cell: ({ fill }: { fill: string }) => <span data-testid="chart-cell" data-fill={fill} />,
    Legend: Shell,
    Pie: Shell,
    PieChart: Shell,
    ResponsiveContainer: Shell,
    // Recharts only renders the hover under a pointer, so the mock puts one
    // there and lets the real readout draw itself.
    Tooltip: ({ content }: { content?: React.ReactElement }) => (
      <div data-testid="chart-tooltip">
        {content
          ? React.cloneElement(content, {
              active: true,
              label: "2026-06-01",
              payload: [{ dataKey: "cost", name: "gpt-4.1", value: 1234 }],
            } as Record<string, unknown>)
          : "tooltip"}
      </div>
    ),
    XAxis: Shell,
    YAxis: Shell,
  };
});

const t: Translate = (key, values) => {
  if (key === "chart.tooltipLabel") return "Spend";
  // The title carries the reader's aggregation label through the catalogue.
  if (key === "chart.titleUsd") return `${values?.label} (USD)`;
  return key;
};

describe("AI cost charts", () => {
  it("renders empty states when chart data has not arrived", () => {
    render(
      <>
        <AICostTimelineChart aggregationLabel="Daily Cost" noDataLabel="No spend yet" t={t} />
        <AICostDistributionCharts />
      </>
    );

    expect(screen.getByText("Daily Cost (USD)")).toBeInTheDocument();
    expect(screen.getByText("No spend yet")).toBeInTheDocument();
    expect(screen.getAllByText("Nothing to show for these dates")).toHaveLength(3);
  });

  it("renders populated timeline and distribution charts", () => {
    render(
      <>
        <AICostTimelineChart
          aggregationLabel="Daily Cost"
          noDataLabel="No spend yet"
          t={t}
          timeline={[{ date: "2026-06-01", cost: 1.23, inputTokens: 1000, outputTokens: 500 }]}
        />
        <AICostDistributionCharts
          modelDistribution={[
            { name: "gpt-4.1", calls: 10, cost: 1.5 },
            { name: "gpt-4.1-mini", calls: 20, cost: 0.5 },
          ]}
          providerDistribution={[
            { providerKey: "openai", calls: 20, cost: 1.75 },
            { providerKey: "unknown", calls: 2, cost: 0.05 },
          ]}
          timeline={[{ date: "2026-06-01", inputTokens: 1000, outputTokens: 500 }]}
        />
      </>
    );

    expect(screen.getByText("Calls by model")).toBeInTheDocument();
    expect(screen.getByText("Cost by provider")).toBeInTheDocument();
    expect(screen.getByText("Tokens in and out")).toBeInTheDocument();
    expect(screen.getAllByTestId("chart-tooltip")[0]).toHaveTextContent("Spend");
    expect(screen.getAllByTestId("chart-cell")).toHaveLength(4);
    expect(screen.queryByText("Nothing to show for these dates")).not.toBeInTheDocument();
  });

  it("folds a long list of use cases into six slices, so the legend stays in its card", () => {
    render(
      <AICostDistributionCharts
        modelDistribution={Array.from({ length: 70 }, (_, i) => ({ name: `USE_CASE_${i}`, calls: 70 - i, cost: 0.01 }))}
      />
    );

    expect(screen.getAllByTestId("chart-cell")).toHaveLength(6);
  });
});
