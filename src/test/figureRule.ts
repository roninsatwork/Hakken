import { appendFileSync } from "node:fs";
import path from "node:path";
import { expect } from "vitest";
import { figureLineFault, figureNameFault, type FigureShape } from "@/src/ui/components/screens/figureRule";

/**
 * The tests' half of the figure rule (`src/ui/components/screens/figureRule.ts`): a figure that says more than its move
 * under its number, or whose name doesn't fit on one line, fails the test that drew it. With `HAKKEN_FIGURE_REPORT` set to a file, every such line is written
 * there instead, with the test file that drew it, so a run lists them all.
 */
export function judgeFigure(shape: FigureShape, { report = process.env.HAKKEN_FIGURE_REPORT } = {}): void {
  const faults = [figureLineFault(shape.label, shape.line), figureNameFault(shape)].filter((fault): fault is string => fault !== null);
  if (faults.length === 0) return;
  if (report) {
    const kind = faults.map((fault) => (fault.startsWith("The box named") ? "name" : "line")).join("+");
    appendFileSync(report, `${kind}\t${shape.label}\t${shape.line}\t${shape.columns}${shape.info ? " i" : ""}${shape.opens ? " >" : ""}\t${path.relative(process.cwd(), expect.getState().testPath ?? "")}\n`);
    return;
  }
  throw new Error(faults.join(" "));
}
