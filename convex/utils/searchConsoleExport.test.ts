import { describe, expect, it } from "vitest";
import { formatPosition } from "../../src/app/(dashboard)/app/search-console/_components/searchConsoleFormat";
import { filePosition } from "./searchConsoleExport";

describe("filePosition", () => {
  it("rounds a half to the even tenth, as Search Console does (data audit, 16 December 2026)", () => {
    expect(filePosition(9.25)).toBe(9.2);
    expect(filePosition(3.25)).toBe(3.2);
    expect(filePosition(8.75)).toBe(8.8);
    expect(filePosition(4.75)).toBe(4.8);
    expect(filePosition(-0.75)).toBe(-0.8);
    expect(filePosition(-1.25)).toBe(-1.2);
  });

  it("rounds anything else to the nearest tenth", () => {
    expect(filePosition(21.43)).toBe(21.4);
    expect(filePosition(21.46)).toBe(21.5);
    expect(filePosition(9.251)).toBe(9.3);
    expect(filePosition(16.95)).toBe(17);
    expect(filePosition(3)).toBe(3);
    expect(filePosition(-0.04)).toBe(0);
    expect(filePosition(2.220446049250313e-16)).toBe(0);
    expect(filePosition(null)).toBeNull();
    expect(filePosition(undefined)).toBeNull();
  });

  it("writes the same tenth the screen shows", () => {
    for (let hundredths = 100; hundredths <= 10_000; hundredths += 5) {
      const position = hundredths / 100;
      expect(filePosition(position)?.toFixed(1)).toBe(formatPosition(position).replace(/,/g, ""));
    }
  });
});
