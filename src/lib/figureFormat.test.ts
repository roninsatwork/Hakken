import { describe, expect, test } from "vitest";
import { formatCountFigure, formatUsdFigure } from "./figureFormat";

describe("headline figures fit their box", () => {
  test("prints dollars short: cents from a dollar, two figures under it, K past a thousand", () => {
    expect(formatUsdFigure(136.558)).toBe("$136.56");
    expect(formatUsdFigure(0.0031)).toBe("$0.0031");
    expect(formatUsdFigure(1365.58)).toBe("$1.4K");
    expect(formatUsdFigure(0)).toBe("$0");
    expect(formatUsdFigure(undefined)).toBe("$0");
  });

  test("prints counts short", () => {
    expect(formatCountFigure(63019272)).toBe("63M");
    expect(formatCountFigure(950)).toBe("950");
  });
});
