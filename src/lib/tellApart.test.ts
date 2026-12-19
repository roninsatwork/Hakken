import { describe, expect, it } from "vitest";
import { apartFrom, tellApart } from "./tellApart";

const KNOB = "Acme and Co - Waltz Round Cupboard Knob on Stepped Rose - Antique Brass";

describe("names that start the same", () => {
  it("keeps the finish and the size that tell them apart", () => {
    const apart = tellApart([`${KNOB} - 32mm`, `${KNOB} - 38mm`, "Acme Cup Handle - Antique Brass"]);
    expect(apart.get(`${KNOB} - 32mm`)?.end).toBe("Antique Brass - 32mm");
    expect(apart.get(`${KNOB} - 38mm`)?.end).toBe("Antique Brass - 38mm");
    // Its two parts are the whole name, so nothing is lost where there's room for it.
    expect(`${apart.get(`${KNOB} - 32mm`)?.start}${apart.get(`${KNOB} - 32mm`)?.end}`).toBe(`${KNOB} - 32mm`);
  });

  it("leaves a name like no other as it is", () => {
    expect(tellApart([`${KNOB} - 32mm`, `${KNOB} - 38mm`, "Standard Bolt"]).has("Standard Bolt")).toBe(false);
    expect(tellApart([`${KNOB} - 32mm`, `${KNOB} - 32mm`]).size).toBe(0);
  });

  it("shows the words that differ when the ends are the same too", () => {
    const apart = apartFrom(["Round Cupboard Knob in Satin with a Stepped Rose - Antique Brass", "Round Cupboard Knob in Black with a Stepped Rose - Antique Brass"]);
    const ends = [...apart.values()].map((one) => one.end);
    expect(ends[0]).toMatch(/^Satin with a/);
    expect(ends[1]).toMatch(/^Black with a/);
  });
});
