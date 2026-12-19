import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, describe, expect, it } from "vitest";

import {
  findHandWrittenParts as scanScreens,
  findStaleFreezes as staleFreezesUnder,
  loadFrozen,
} from "./check-screen-kit.mjs";

/**
 * The guard is only worth having if it bites on the thing that actually
 * happened: a screen drawing a table by hand twelve inches from a shared one.
 * So the tests that matter are the two probes — a hand-written table and a
 * hand-written field — and the two it must leave alone, a tick box and a screen
 * that uses the kit properly.
 *
 * The parser gets its own test because it is the part most likely to rot
 * quietly. An input whose type sits after an event handler is the common shape
 * in this codebase, and reading the handler's arrow as the end of the tag would
 * make every tick box look like a text field.
 */

/*
  The probes live in a scratch tree shaped like the repo, never in the repo.

  They were written into the real `src/app`, and for the moment each existed
  every other check walking the tree could see it — on 2026-09-22 the fence
  checker listed one, it was deleted, and its read failed a suite that had
  nothing wrong with it. Every probe below is scanned from here instead.
*/
const scratchRoot = fs.mkdtempSync(path.join(os.tmpdir(), "screen-kit-probe-"));
const probe = path.join(scratchRoot, "src", "app", "(dashboard)", "__screen_kit_probe__.tsx");
const probeRelative = path.relative(scratchRoot, probe);
fs.mkdirSync(path.dirname(probe), { recursive: true });

const write = (body) => fs.writeFileSync(probe, body);

/** The checks as the probes need them: read from the scratch tree. */
const findHandWrittenParts = (frozen = loadFrozen()) => scanScreens(frozen, scratchRoot);
const findStaleFreezes = (frozen = loadFrozen()) => staleFreezesUnder(frozen, scratchRoot);

afterEach(() => {
  if (fs.existsSync(probe)) fs.rmSync(probe);
});

afterAll(() => {
  fs.rmSync(scratchRoot, { recursive: true, force: true });
});

describe("the screen kit guard", () => {
  it("passes on the codebase as it stands", () => {
    expect(scanScreens()).toEqual([]);
    expect(staleFreezesUnder()).toEqual([]);
  });

  it("catches a new screen that draws a table by hand", () => {
    write(
      "export const Probe = () => (\n" +
        '  <table className="w-full">\n' +
        "    <tbody><tr><td>probe</td></tr></tbody>\n" +
        "  </table>\n" +
        ");\n"
    );

    const offenders = findHandWrittenParts();

    expect(offenders).toContainEqual({ rule: "tables", file: probeRelative, line: 2 });
  });

  it("catches a new screen that draws a text field by hand", () => {
    write(
      "export const Probe = () => (\n" +
        '  <label>Name<input type="text" value="" onChange={() => {}} /></label>\n' +
        ");\n"
    );

    const offenders = findHandWrittenParts();

    expect(offenders).toContainEqual({ rule: "inputs", file: probeRelative, line: 2 });
  });

  it("catches an input with no type at all", () => {
    write('export const Probe = () => <input value="" onChange={() => {}} />;\n');

    expect(findHandWrittenParts().some((o) => o.rule === "inputs")).toBe(true);
  });

  it("treats a type decided at runtime as a text field", () => {
    write(
      "export const Probe = ({ kind }: { kind: string }) => (\n" +
        '  <input type={kind} value="" onChange={() => {}} />\n' +
        ");\n"
    );

    expect(findHandWrittenParts().some((o) => o.rule === "inputs")).toBe(true);
  });

  // Left alone until 2026-08-22, when `Checkbox` gave the rule a correct fix
  // to point at. Before that a tick box was a build failure with no answer.
  it("catches a hand-written tick box", () => {
    write('export const Probe = () => <input type="checkbox" checked readOnly />;\n');

    expect(findHandWrittenParts().some((o) => o.rule === "checkboxes")).toBe(true);
  });

  it("reads the type past an event handler", () => {
    // The shape the brace-aware parser exists for: stopping at the arrow in
    // `onChange` would lose the type and report this tick box as a text field.
    write(
      "export const Probe = () => (\n" +
        "  <input\n" +
        "    checked={false}\n" +
        "    onChange={(event) => console.log(event.target.checked)}\n" +
        '    type="checkbox"\n' +
        "  />\n" +
        ");\n"
    );

    const found = findHandWrittenParts().filter((o) => o.file === probeRelative);
    expect(found.some((o) => o.rule === "checkboxes")).toBe(true);
    expect(found.some((o) => o.rule === "inputs")).toBe(false);
  });

  it("leaves a file picker, a colour swatch and a slider alone", () => {
    write(
      "export const Probe = () => (\n" +
        "  <>\n" +
        '    <input type="file" />\n' +
        '    <input type="color" />\n' +
        '    <input type="range" />\n' +
        "  </>\n" +
        ");\n"
    );

    expect(findHandWrittenParts().some((o) => o.file === probeRelative)).toBe(false);
  });

  it("accepts a screen built from the kit", () => {
    write(
      'import { DataTable } from "@/src/ui/components/screens/DataTable";\n' +
        'import { Field } from "@/src/ui/components/screens/Field";\n' +
        'import { PageHeader } from "@/src/ui/components/screens/PageHeader";\n' +
        "export const Probe = () => (\n" +
        "  <div>\n" +
        '    <PageHeader title="Probe" description="Built from the kit." />\n' +
        "    <DataTable\n" +
        '      columns={[{ key: "name", header: "Name", cell: () => <Field label="Name" value="" onChange={() => {}} /> }]}\n' +
        "      rows={[]}\n" +
        '      footer={{ mode: "paged", page: 1, totalPages: 1, totalCount: 0, pageSize: 25, isLoading: false, onPageChange: () => {} }}\n' +
        "    />\n" +
        "  </div>\n" +
        ");\n"
    );

    expect(findHandWrittenParts().some((o) => o.file === probeRelative)).toBe(false);
  });

  /*
    The rule about a screen's shape rather than its parts. Every probe above
    asks "was this drawn by hand?", and the Features screen answered no to all
    of them while still being wrong: it took DataTable whole and put its title
    inside the table instead of above the search box.
  */
  it("catches a list screen with no header above its table", () => {
    write(
      'import { DataTable } from "@/src/ui/components/screens/DataTable";\n' +
        "export const Probe = () => (\n" +
        '  <DataTable columns={[]} rows={[]} cardHeader={<h2>Features</h2>} />\n' +
        ");\n"
    );

    expect(findHandWrittenParts().some((o) => o.rule === "anatomy")).toBe(true);
  });

  it("catches a header that sits below the table rather than above it", () => {
    write(
      'import { DataTable } from "@/src/ui/components/screens/DataTable";\n' +
        'import { PageHeader } from "@/src/ui/components/screens/PageHeader";\n' +
        "export const Probe = () => (\n" +
        "  <div>\n" +
        "    <DataTable columns={[]} rows={[]} />\n" +
        '    <PageHeader title="Probe" />\n' +
        "  </div>\n" +
        ");\n"
    );

    expect(findHandWrittenParts().some((o) => o.rule === "anatomy")).toBe(true);
  });

  it("accepts a record page whose header is DetailHeader", () => {
    write(
      'import { DataTable } from "@/src/ui/components/screens/DataTable";\n' +
        'import { DetailHeader } from "@/src/ui/components/screens/PageHeader";\n' +
        "export const Probe = () => (\n" +
        "  <div>\n" +
        '    <DetailHeader back={{ label: "Back", href: "/" }} title="Probe" />\n' +
        "    <DataTable columns={[]} rows={[]} />\n" +
        "  </div>\n" +
        ");\n"
    );

    expect(findHandWrittenParts().some((o) => o.rule === "anatomy")).toBe(false);
  });

  it("leaves a screen with no table alone", () => {
    write('export const Probe = () => <p>No table here.</p>;\n');

    expect(findHandWrittenParts().some((o) => o.rule === "anatomy")).toBe(false);
  });

  /*
    The rule the other two kept missing. This probe passes both of them — it
    writes no `<table>` and no `<input>`, and every part it uses is the shared
    one — and it is still a screen assembling its own table, which is where
    every drift found on 2026-08-16 and 17 actually lived.
  */
  it("catches a screen that assembles a table from the kit's loose parts", () => {
    write(
      'import { TableShell, TableHeaderRow, TableHeaderCell } from "@/src/ui/components/screens/Table";\n' +
        "export const Probe = () => (\n" +
        "  <TableShell>\n" +
        "    <thead><TableHeaderRow><TableHeaderCell>Name</TableHeaderCell></TableHeaderRow></thead>\n" +
        "    <tbody><tr><td>probe</td></tr></tbody>\n" +
        "  </TableShell>\n" +
        ");\n"
    );

    expect(findHandWrittenParts()).toContainEqual({
      rule: "assembled",
      file: probeRelative,
      line: 1,
    });
  });

  it("leaves a screen with no table alone", () => {
    write(
      'import { Field } from "@/src/ui/components/screens/Field";\n' +
        "export const Probe = () => <Field label=\"Name\" value=\"\" onChange={() => {}} />;\n"
    );

    expect(findHandWrittenParts().some((o) => o.file === probeRelative)).toBe(false);
  });

  it("freezes a screen per rule, so an old table buys no exemption from the other", () => {
    write(
      "export const Probe = () => (\n" +
        "  <table>\n" +
        '    <tbody><tr><td><input type="text" value="" onChange={() => {}} /></td></tr></tbody>\n' +
        "  </table>\n" +
        ");\n"
    );

    const offenders = findHandWrittenParts(
      loadFrozen({ tables: [probeRelative], inputs: [] })
    ).filter((offender) => offender.file === probeRelative);

    expect(offenders.map((offender) => offender.rule)).toEqual(["inputs"]);
  });
});

describe("the buttons rule", () => {
  const oneButton = 'export const Probe = () => <button type="button">probe</button>;\n';
  const twoButtons =
    "export const Probe = () => (\n" +
    "  <>\n" +
    '    <button type="button">one</button>\n' +
    '    <button type="button">two</button>\n' +
    "  </>\n" +
    ");\n";

  it("catches a raw button in a file with no frozen count", () => {
    write(oneButton);

    expect(findHandWrittenParts()).toContainEqual({
      rule: "buttons",
      file: probeRelative,
      count: 1,
      frozen: 0,
    });
  });

  it("lets a file keep exactly the raw buttons it had", () => {
    write(twoButtons);

    const offenders = findHandWrittenParts(
      loadFrozen({ tables: [], inputs: [], assembled: [], buttons: { [probeRelative]: 2 } })
    ).filter((offender) => offender.file === probeRelative);

    expect(offenders).toEqual([]);
  });

  it("fails the moment a file draws one more than it had", () => {
    write(twoButtons);

    expect(
      findHandWrittenParts(
        loadFrozen({ tables: [], inputs: [], assembled: [], buttons: { [probeRelative]: 1 } })
      )
    ).toContainEqual({ rule: "buttons", file: probeRelative, count: 2, frozen: 1 });
  });

  it("allows a shrink without complaint", () => {
    write(oneButton);

    const frozen = loadFrozen({
      tables: [],
      inputs: [],
      assembled: [],
      buttons: { [probeRelative]: 3 },
    });

    expect(findHandWrittenParts(frozen).some((o) => o.file === probeRelative)).toBe(false);
    expect(findStaleFreezes(frozen).some((s) => s.file === probeRelative)).toBe(false);
  });



  it("does not count the kit's own <Button>", () => {
    write(
      'import { Button } from "@/src/ui/components/screens/Button";\n' +
        'export const Probe = () => <Button variant="ghost">probe</Button>;\n'
    );

    expect(findHandWrittenParts().some((o) => o.file === probeRelative)).toBe(false);
  });

  it("reports a freeze whose file has lost its last raw button", () => {
    write("export const Probe = () => <div>no buttons here</div>;\n");

    const stale = findStaleFreezes(
      loadFrozen({ tables: [], inputs: [], assembled: [], buttons: { [probeRelative]: 2 } })
    );

    expect(stale).toEqual([
      { rule: "buttons", file: probeRelative, reason: "no longer hand-writes a raw <button>" },
    ]);
  });

  it("reports a freeze whose file has gone", () => {
    const gone = "src/app/(dashboard)/__deleted_screen__.tsx";
    const stale = findStaleFreezes(
      loadFrozen({ tables: [], inputs: [], assembled: [], buttons: { [gone]: 4 } })
    );

    expect(stale).toEqual([{ rule: "buttons", file: gone, reason: "no longer exists" }]);
  });
});

describe("the frozen lists", () => {
  it("names only files that exist", () => {
    const frozen = loadFrozen();
    const missing = [...frozen.tables, ...frozen.inputs].filter(
      (relative) => !fs.existsSync(path.join(process.cwd(), relative))
    );

    expect(missing).toEqual([]);
  });

  it("reports a freeze whose screen has moved onto the kit", () => {
    write(
      'import { TableShell } from "@/src/ui/components/screens/Table";\n' +
        "export const Probe = () => <TableShell><tbody /></TableShell>;\n"
    );

    const stale = findStaleFreezes(loadFrozen({ tables: [probeRelative], inputs: [] }));

    expect(stale).toEqual([
      { rule: "tables", file: probeRelative, reason: "no longer hand-writes a table" },
    ]);
  });

  it("reports a freeze whose screen has gone", () => {
    const stale = findStaleFreezes(
      loadFrozen({ tables: [], inputs: ["src/app/(dashboard)/__deleted_screen__.tsx"] })
    );

    expect(stale).toEqual([
      { rule: "inputs", file: "src/app/(dashboard)/__deleted_screen__.tsx", reason: "no longer exists" },
    ]);
  });
});

/**
 * The two rules added on 2026-08-22, after the header work.
 *
 * They exist because of a specific failure: the AI section's established
 * anatomy is title, rule, tab strip, and three screens drifted off it while
 * the whole company section never had the rule at all. Nothing in the build
 * noticed, because a screen missing a line still looks like a screen. The
 * headings rule stops the next hand-drawn title; the header-rule rule stops
 * the next hand-drawn line.
 */
describe("the headings rule", () => {
  const oneHeading = 'export const Probe = () => <h1 className="text-2xl">Probe</h1>;\n';

  it("catches a screen that draws its own page heading", () => {
    write(oneHeading);

    expect(findHandWrittenParts()).toContainEqual({
      rule: "headings",
      file: probeRelative,
      count: 1,
      frozen: 0,
    });
  });

  it("lets a screen keep exactly the headings it had", () => {
    write(oneHeading);

    const offenders = findHandWrittenParts(
      loadFrozen({ tables: [], inputs: [], assembled: [], headings: { [probeRelative]: 1 } })
    ).filter((offender) => offender.rule === "headings" && offender.file === probeRelative);

    expect(offenders).toEqual([]);
  });

  it("leaves a screen that takes its heading from the kit alone", () => {
    write(
      'import { PageHeader } from "@/src/ui/components/screens/PageHeader";\n' +
        "export const Probe = () => <PageHeader icon={null} title=\"Probe\" divider />;\n"
    );

    expect(
      findHandWrittenParts().filter((offender) => offender.rule === "headings")
    ).toEqual([]);
  });

  it("reports a frozen screen that has since moved onto the kit", () => {
    write('export const Probe = () => <PageHeader icon={null} title="Probe" />;\n');

    const stale = findStaleFreezes(
      loadFrozen({ tables: [], inputs: [], headings: { [probeRelative]: 1 } })
    );

    expect(stale).toContainEqual({
      rule: "headings",
      file: probeRelative,
      reason: "no longer draws a heading by hand",
    });
  });
});

describe("the header rule rule", () => {
  it("catches a screen drawing the header's underline by hand", () => {
    write(
      'export const Probe = () => <div className="border-b border-border-dim pb-6" />;\n'
    );

    expect(
      findHandWrittenParts().filter((offender) => offender.rule === "headerRule")
    ).toContainEqual({ rule: "headerRule", file: probeRelative, line: 1 });
  });

  it("leaves an ordinary bottom border alone — a card is not a header", () => {
    write('export const Probe = () => <div className="border-b border-border-dim/50 p-4" />;\n');

    expect(
      findHandWrittenParts().filter((offender) => offender.rule === "headerRule")
    ).toEqual([]);
  });
});

/**
 * The rule added on 2026-08-23, and the reason it took an extra day.
 *
 * The tick box rule shipped the day before and caught the shape it was written
 * for. It did not catch three system settings screens drawing the same idea a
 * different way: a bordered card per row with a toggle glyph on the right,
 * saying its state in colour alone. No `<table>`, no `<input>`, no tick box,
 * and their raw buttons were already frozen — so every rule passed and the
 * screens still did not match. Anthony found them by opening them.
 */
describe("the switches rule", () => {
  const handSwitch =
    'import { ToggleLeft, ToggleRight } from "lucide-react";\n' +
    "export const Probe = ({ on }: { on: boolean }) => (\n" +
    '  <span aria-pressed={on}>{on ? <ToggleRight /> : <ToggleLeft />}</span>\n' +
    ");\n";

  it("catches a screen that draws an on/off switch out of toggle glyphs", () => {
    write(handSwitch);

    expect(findHandWrittenParts()).toContainEqual({
      rule: "switches",
      file: probeRelative,
      line: 3,
    });
  });

  it("reports one switch once rather than once per state", () => {
    write(handSwitch);

    const offenders = findHandWrittenParts().filter(
      (offender) => offender.rule === "switches" && offender.file === probeRelative
    );

    expect(offenders).toHaveLength(1);
  });

  it("leaves a screen whose switch is the kit's tick box alone", () => {
    write(
      'import { Checkbox } from "@/src/ui/components/screens/Checkbox";\n' +
        'export const Probe = () => <Checkbox label="On" checked onChange={() => {}} />;\n'
    );

    expect(
      findHandWrittenParts().filter((offender) => offender.rule === "switches")
    ).toEqual([]);
  });

  it("reports a freeze whose screen has moved onto the kit", () => {
    write('export const Probe = () => <p>No switch here.</p>;\n');

    const stale = findStaleFreezes(
      loadFrozen({ tables: [], inputs: [], switches: [probeRelative] })
    );

    expect(stale).toContainEqual({
      rule: "switches",
      file: probeRelative,
      reason: "no longer hand-writes an on/off switch",
    });
  });
});

/**
 * The rule about two screens copying each other.
 *
 * Every rule above asks whether a screen redrew a part the kit owns, and a
 * private copy of `SettingSwitch` answers no: it redrew a part the screen next
 * door had already redrawn. Two screens held one, a row-height apart from the
 * kit's and from each other, and nothing saw them for months.
 */
describe("the shadows rule", () => {
  it("catches a screen declaring a component the kit already exports", () => {
    write(
      "function SettingSwitch({ label }: { label: string }) {\n" +
        "  return <span>{label}</span>;\n" +
        "}\n" +
        "export const Probe = () => <SettingSwitch label=\"On\" />;\n"
    );

    expect(findHandWrittenParts()).toContainEqual({
      rule: "shadows",
      file: probeRelative,
      line: 1,
      name: "SettingSwitch",
    });
  });

  it("catches the arrow form as well as the function form", () => {
    write('const StatusLabel = () => <span />;\nexport const Probe = () => <StatusLabel />;\n');

    expect(
      findHandWrittenParts().some(
        (offender) => offender.rule === "shadows" && offender.name === "StatusLabel"
      )
    ).toBe(true);
  });

  it("leaves a screen that imports the kit's alone", () => {
    write(
      'import { SettingSwitch } from "@/src/ui/components/screens/SettingsCard";\n' +
        'export const Probe = () => <SettingSwitch label="On" description="" checked onChange={() => {}} />;\n'
    );

    expect(
      findHandWrittenParts().filter((offender) => offender.rule === "shadows")
    ).toEqual([]);
  });

  // The fix for a component that genuinely is something else: name it for what
  // it adds, so a reader who sees a familiar name is not misled.
  it("leaves a differently-named wrapper alone", () => {
    write(
      'import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";\n' +
        "function RunStatusLabel() {\n" +
        '  return <StatusLabel tone="info">Running</StatusLabel>;\n' +
        "}\n" +
        "export const Probe = () => <RunStatusLabel />;\n"
    );

    expect(
      findHandWrittenParts().filter((offender) => offender.rule === "shadows")
    ).toEqual([]);
  });

  it("reads the kit's names from the kit, so a real export is protected", () => {
    // Not a name this test invented: DataTable is exported by the kit today, so
    // the rule must already know about it without anything being listed here.
    write("function DataTable() {\n  return <div />;\n}\nexport const Probe = () => <DataTable />;\n");

    expect(
      findHandWrittenParts().some(
        (offender) => offender.rule === "shadows" && offender.name === "DataTable"
      )
    ).toBe(true);
  });

  it("reports a freeze whose screen has stopped shadowing", () => {
    write('export const Probe = () => <p>Nothing shadowed here.</p>;\n');

    const stale = findStaleFreezes(
      loadFrozen({ tables: [], inputs: [], shadows: [probeRelative] })
    );

    expect(stale).toContainEqual({
      rule: "shadows",
      file: probeRelative,
      reason: "no longer hand-writes a component the kit already exports",
    });
  });
});

/**
 * The rule about a list drawn by hand rather than a part drawn by hand.
 *
 * `last:border-0` is the tell. Nobody writes "except the last one" about a
 * single box, so the class only appears when a screen is drawing its own run of
 * rows — and every hand-drawn run found in the 2026-08-23 sweep had got the same
 * three things slightly differently: the divider, the row rhythm, and what the
 * list said when it was empty.
 */
describe("the dividers rule", () => {
  it("catches a screen drawing its own divided list", () => {
    write(
      "export const Probe = ({ rows }: { rows: string[] }) => (\n" +
        "  <div>\n" +
        '    {rows.map((row) => <p key={row} className="border-b border-border-dim/50 last:border-0">{row}</p>)}\n' +
        "  </div>\n" +
        ");\n"
    );

    expect(findHandWrittenParts()).toContainEqual({
      rule: "dividers",
      file: probeRelative,
      line: 3,
    });
  });

  it("catches the border-b-0 spelling too", () => {
    write('export const Probe = () => <p className="border-b last:border-b-0">one</p>;\n');

    expect(
      findHandWrittenParts().some((offender) => offender.rule === "dividers")
    ).toBe(true);
  });

  it("reports one list once rather than once per row", () => {
    write(
      "export const Probe = () => (\n" +
        "  <div>\n" +
        '    <p className="last:border-0">a</p>\n' +
        '    <p className="last:border-0">b</p>\n' +
        "  </div>\n" +
        ");\n"
    );

    const offenders = findHandWrittenParts().filter(
      (offender) => offender.rule === "dividers" && offender.file === probeRelative
    );

    expect(offenders).toHaveLength(1);
  });

  it("leaves an ordinary bottom border alone — one box is not a list", () => {
    write('export const Probe = () => <div className="border-b border-border-dim/50 p-4" />;\n');

    expect(
      findHandWrittenParts().filter((offender) => offender.rule === "dividers")
    ).toEqual([]);
  });

  it("leaves a screen that takes its list from the kit alone", () => {
    write(
      'import { CompactList } from "@/src/ui/components/screens/CompactList";\n' +
        "export const Probe = () => (\n" +
        '  <CompactList rows={[]} columns={[]} rowKey={() => "1"} empty="Nothing" />\n' +
        ");\n"
    );

    expect(
      findHandWrittenParts().filter((offender) => offender.rule === "dividers")
    ).toEqual([]);
  });

  it("reports a freeze whose screen has moved onto the kit", () => {
    write('export const Probe = () => <p>No list here.</p>;\n');

    const stale = findStaleFreezes(
      loadFrozen({ tables: [], inputs: [], dividers: [probeRelative] })
    );

    expect(stale).toContainEqual({
      rule: "dividers",
      file: probeRelative,
      reason: "no longer hand-writes a divided list",
    });
  });
});

/**
 * The kit parts made on 2026-10-03 — Figure, ChartCard, Notice, Meter,
 * Change — each found copied by hand in three sections. A copy gives itself
 * away by the part's own classes, or by an arrow typed into a screen.
 */
describe("the copied kit looks rule", () => {
  const recipeHits = () => findHandWrittenParts().filter((offender) => offender.rule === "recipes" && offender.file === probeRelative);

  it("catches each part's look copied by hand, naming the part", () => {
    write(
      "export const Probe = () => (\n" +
        "  <div>\n" +
        '    <div className="rounded-2xl border border-border-dim bg-card/40 px-5 py-4">807</div>\n' +
        '    <section className="rounded-2xl border border-border-dim bg-card/40 p-5">chart</section>\n' +
        '    <div className="rounded-[12px] border border-warning/30 bg-warning/5 p-4">careful</div>\n' +
        '    <span className="h-1.5 w-40 rounded-full bg-hover" />\n' +
        "    <span>▲ 12</span>\n" +
        "  </div>\n" +
        ");\n"
    );

    expect(recipeHits().map((hit) => hit.name)).toEqual(["Figure", "ChartCard", "Notice", "Meter", "Change"]);
    expect(recipeHits()[0]).toMatchObject({ line: 3 });
  });

  it("catches the notice's outline look copied by hand", () => {
    write(
      "export const Probe = () => (\n" +
        '  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[12px] border border-border-dim p-4 text-secondary">careful</div>\n' +
        ");\n"
    );

    expect(recipeHits().map((hit) => hit.name)).toEqual(["Notice"]);
  });

  it("leaves a comment that mentions an arrow, and a different padding, alone", () => {
    write(
      "/** Places a position rose (▲) or fell (▼). */\n" +
        'export const Probe = () => <div className="rounded-2xl border border-border-dim bg-card/40 p-6" />;\n'
    );

    expect(recipeHits()).toEqual([]);
  });

  it("leaves a screen that takes the parts from the kit alone", () => {
    write(
      'import { Figure } from "@/src/ui/components/screens/Figure";\n' +
        'import { Change } from "@/src/ui/components/screens/Change";\n' +
        'export const Probe = () => <Figure label="Keywords" value="807" detail={<Change by={12} />} />;\n'
    );

    expect(recipeHits()).toEqual([]);
  });

  it("reports a freeze whose screen has moved onto the kit", () => {
    write('export const Probe = () => <p>Nothing copied here.</p>;\n');

    const stale = findStaleFreezes(loadFrozen({ tables: [], inputs: [], recipes: [probeRelative] }));

    expect(stale).toContainEqual({ rule: "recipes", file: probeRelative, reason: "no longer hand-writes a kit part's own look" });
  });
});

/**
 * Every pill went on 2026-09-29 (Anthony: "a give away it's AI designed"); a
 * status became a StatusLabel, a kind a TagLabel. These probes are the two ways
 * a pill would come back: drawn in a class string, or declared as a part.
 */
describe("the pill rules", () => {
  const pill =
    'export const Probe = () => <span className="rounded-full border border-success/20 bg-success/10 px-2 py-0.5 text-[10px] text-success">Done</span>;\n';

  it("catches a pill drawn by hand", () => {
    write(pill);

    expect(findHandWrittenParts()).toContainEqual({ rule: "pills", file: probeRelative, count: 1, frozen: 0 });
  });

  it("catches one split across a template literal", () => {
    write(
      "export const Probe = ({ on }: { on: boolean }) => (\n" +
        "  <span className={`rounded-md px-2 py-1 text-[11px] ${\n" +
        '    on ? "bg-warning/10 text-warning" : "bg-foreground/5 text-muted"\n' +
        "  }`}>State</span>\n" +
        ");\n"
    );

    expect(findHandWrittenParts().some((offender) => offender.rule === "pills")).toBe(true);
  });

  it("leaves a button, a panel and the kit's labels alone", () => {
    write(
      'import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";\n' +
        "export const Probe = () => (\n" +
        "  <>\n" +
        '    <a className="rounded-full bg-brand/10 px-3 py-1 text-[11px] hover:bg-brand/20">Open</a>\n' +
        '    <div className="rounded-[12px] border border-warning/20 bg-warning/10 px-3 py-2 text-[13px]">A notice</div>\n' +
        '    <StatusLabel tone="success">Done</StatusLabel>\n' +
        "  </>\n" +
        ");\n"
    );

    expect(findHandWrittenParts().filter((offender) => offender.rule === "pills")).toEqual([]);
  });

  it("lets a file keep the pill-shaped things it had, and no more", () => {
    write(pill);

    expect(findHandWrittenParts(loadFrozen({ pills: { [probeRelative]: 1 } })).some((o) => o.rule === "pills")).toBe(false);
    expect(findStaleFreezes(loadFrozen({ pills: { [probeRelative]: 2 } }))).toEqual([]);

    write('export const Probe = () => <span>Done</span>;\n');
    expect(findStaleFreezes(loadFrozen({ pills: { [probeRelative]: 1 } }))).toContainEqual({
      rule: "pills",
      file: probeRelative,
      reason: "no longer draws a pill",
    });
  });

  it("catches a part named as a pill, a badge or a chip", () => {
    write(
      "export function PlanBadge() { return null; }\n" +
        "const RoleChip = () => null;\n" +
        "export function RunStatusLabel() { return null; }\n"
    );

    const named = findHandWrittenParts().filter((offender) => offender.rule === "pillNames");
    expect(named.map((offender) => offender.name)).toEqual(["PlanBadge", "RoleChip"]);
    expect(named[0]).toMatchObject({ file: probeRelative, line: 1 });
  });

  it("lets a frozen name stay, and reports it once it is gone", () => {
    write("export function PlanBadge() { return null; }\n");
    expect(findHandWrittenParts(loadFrozen({ pillNames: ["PlanBadge"] })).some((o) => o.rule === "pillNames")).toBe(false);

    write("export function PlanLabel() { return null; }\n");
    expect(findStaleFreezes(loadFrozen({ pillNames: ["PlanBadge"] }))).toContainEqual({
      rule: "pillNames",
      file: "PlanBadge",
      reason: "is no longer declared",
    });
  });
});

describe("the one-choice filters rule", () => {
  const single =
    'import { Select } from "@/src/ui/components/screens/Select";\n' +
    "export const Probe = ({ kind, setKind }: { kind: string; setKind: (next: string) => void }) => (\n" +
    '  <Select chip={{ label: "Kind", choice: kind ? kind : null }} value={kind} onChange={setKind}>\n' +
    '    <option value="">Every kind</option>\n' +
    "  </Select>\n" +
    ");\n";

  it("catches a filter drawn as a one-choice dropdown", () => {
    write(single);

    expect(findHandWrittenParts()).toContainEqual({ rule: "singleFilters", file: probeRelative, count: 1, frozen: 0 });
  });

  it("catches the `|| null` form and TableFilterSelect", () => {
    write(
      "export const Probe = ({ host }: { host: string }) => (\n" +
        "  <>\n" +
        '    <Select chip={{ label: "Website", choice: host || null }} value={host} onChange={() => {}} />\n' +
        '    <TableFilterSelect label="Owner" options={[]} value={null} onChange={() => {}} allLabel="All" filterPlaceholder="" noMatchesLabel="" />\n' +
        "  </>\n" +
        ");\n"
    );

    expect(findHandWrittenParts()).toContainEqual({ rule: "singleFilters", file: probeRelative, count: 2, frozen: 0 });
  });

  it("catches a drop-down whose first choice is every one, however its chip is drawn, once", () => {
    write(
      "export const Probe = ({ kind, setKind }: { kind: string; setKind: (next: string) => void }) => (\n" +
        '  <Select chip={{ label: "Kind", choice: kind }} value={kind} onChange={(next) => setKind(next)}>\n' +
        '    <option value="all">{t("filters.allKinds")}</option>\n' +
        "  </Select>\n" +
        ");\n"
    );

    expect(findHandWrittenParts()).toContainEqual({ rule: "singleFilters", file: probeRelative, count: 1, frozen: 0 });
  });

  it("leaves a form's choice that happens to say every alone", () => {
    write(
      "export const Probe = ({ who, setWho }: { who: string; setWho: (next: string) => void }) => (\n" +
        "  <Select value={who} onChange={setWho}>\n" +
        '    <option value="GLOBAL">{t("everyCompany")}</option>\n' +
        "  </Select>\n" +
        ");\n"
    );

    expect(findHandWrittenParts().filter((offender) => offender.rule === "singleFilters")).toEqual([]);
  });

  it("leaves a tick list and a picker that always shows a choice alone", () => {
    write(
      "export const Probe = ({ site, kinds }: { site: { id: string; host: string }; kinds: string[] }) => (\n" +
        "  <>\n" +
        '    <TickSelect label="Kind" everyWord="Every kind" choices={[]} ticked={kinds} onChange={() => {}} />\n' +
        '    <Select chip={{ label: "Website", choice: site.host }} value={site.id} onChange={() => {}} />\n' +
        "  </>\n" +
        ");\n"
    );

    expect(findHandWrittenParts().filter((offender) => offender.rule === "singleFilters")).toEqual([]);
  });

  it("lets a file keep the one-choice filters it had, and no more", () => {
    write(single);

    expect(findHandWrittenParts(loadFrozen({ singleFilters: { [probeRelative]: 1 } })).some((o) => o.rule === "singleFilters")).toBe(false);
    expect(findStaleFreezes(loadFrozen({ singleFilters: { [probeRelative]: 1 } }))).toEqual([]);

    write('export const Probe = () => <span>Done</span>;\n');
    expect(findStaleFreezes(loadFrozen({ singleFilters: { [probeRelative]: 1 } }))).toContainEqual({
      rule: "singleFilters",
      file: probeRelative,
      reason: "no longer draws a one-choice filter",
    });
  });
});
