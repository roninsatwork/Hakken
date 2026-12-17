import { describe, expect, it } from "vitest";
import { formatPosition } from "./searchConsoleFormat";

describe("formatPosition", () => {
  // Search Console writes a position on a half to the even tenth (data audit, 16 December 2026): pages of
  // ronins.co.uk at 9.25, 5.25 and 4.25 read 9.2, 5.2 and 4.2 there, and those at 8.75 and 4.75 read 8.8 and 4.8.
  it("rounds a half to the even tenth, as Google does", () => {
    expect(formatPosition(9.25)).toBe("9.2");
    expect(formatPosition(5.25)).toBe("5.2");
    expect(formatPosition(4.25)).toBe("4.2");
    expect(formatPosition(8.75)).toBe("8.8");
    expect(formatPosition(4.75)).toBe("4.8");
  });

  it("rounds everything else to the nearest tenth", () => {
    expect(formatPosition(21.43)).toBe("21.4");
    expect(formatPosition(21.46)).toBe("21.5");
    expect(formatPosition(3)).toBe("3.0");
    expect(formatPosition(null)).toBe("–");
  });
});
