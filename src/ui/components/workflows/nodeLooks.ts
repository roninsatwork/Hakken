import {
  CHART_SERIES_AMBER,
  CHART_SERIES_BLUE,
  CHART_SERIES_EMERALD,
  CHART_SERIES_ORANGE,
  CHART_SERIES_ROSE,
  CHART_SERIES_SLATE,
  CHART_SERIES_TEAL,
  CHART_SERIES_VIOLET,
} from "@/src/ui/components/charts/chartPalette";

/**
 * The colour each kind of step wears on the flow editor's canvas and in its library. A step on the canvas is one of
 * the canvas's own marks, as a bar is a chart's, so its colour comes from the chart palette rather than a typed
 * Tailwind colour (the new look, docs/design-system, 17 December 2026). Only the step's icon takes it: the box itself is
 * square, in a thin line, with nothing tinted behind it.
 */
export const NODE_COLOURS: Record<string, string> = {
  triggerNode: CHART_SERIES_AMBER,
  agentNode: "var(--color-brand)",
  actionNode: CHART_SERIES_BLUE,
  logicNode: CHART_SERIES_VIOLET,
  mergeNode: CHART_SERIES_ROSE,
  iteratorNode: CHART_SERIES_TEAL,
  codeNode: CHART_SERIES_EMERALD,
  databaseNode: CHART_SERIES_ORANGE,
  waitNode: CHART_SERIES_SLATE,
  approvalNode: CHART_SERIES_ROSE,
  emailNode: CHART_SERIES_ROSE,
};

/** A step's colour, or the words' own colour for a kind with none. */
export function nodeColour(type: string): string {
  return NODE_COLOURS[type] ?? "var(--color-foreground)";
}

/**
 * The dots a line is drawn from and to. They stay round: they're the canvas's own marks, the ends of its lines, as a
 * chart's dots are (Anthony, 17 December 2026, on the flow editor: its boxes square, its dots may stay round). Kept as a list
 * of classes because React Flow's own handle styles need the `!` to be beaten.
 */
export const HANDLE_IN = ["!w-4", "!h-4", "!bg-background", "!border-2", "!border-line-control", "!rounded-full", "!-ml-[8px]", "transition-transform", "hover:scale-125"].join(" ");
export const HANDLE_OUT = ["!w-4", "!h-4", "!bg-brand", "!border-2", "!border-brand", "!rounded-full", "!-mr-[8px]", "transition-transform", "hover:scale-125"].join(" ");

/** A field or schema name on a step: a code name, so it keeps the numbers' face, in a thin square line. */
export const NODE_TAG = "border border-line px-1.5 py-0.5 font-mono text-[10px]";
