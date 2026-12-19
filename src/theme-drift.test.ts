import ratchets from "../code-ratchets.json";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The theme-drift ratchet (theme compliance plan, Phase 4).
 *
 * The Aesthetics screen can only tell the truth while the app actually uses
 * its tokens. This test counts the two ways a component can bypass them —
 * hardcoded hex in class strings and raw Tailwind palette classes — and fails
 * if the count RISES above the recorded baseline. Whoever lowers the count
 * updates the baseline downward in the same commit; it must never go up.
 *
 * Excluded on purpose:
 * - tests and e2e fixtures (assertions, not rendered UI);
 * - `src/app/(public)` — the marketing/login surface keeps its own deliberate
 *   cream palette (owner scope decision, 2026-08-10);
 * - the sanctioned palette modules (movement pose colours, chart series
 *   colours, the wiki map's starfield, and Google's own four colours in the
 *   Google update marker's logo), which are domain palettes typed once on purpose.
 */

const SRC_ROOT = join(__dirname);

const EXCLUDED_PATH_PARTS = [
  "/app/(public)/",
  "/ui/components/charts/chartPalette.ts",
  // The wiki map's starfield: Anthony chose the upstream framework's look for it, 2026-11-21
  // (wiki-sonae-catch-up-plan-2026-11-21.md, S3). Canvas dots take one colour each, never a theme token.
  "/ui/components/dots/dotsPalette.ts",
  "/ui/components/charts/GoogleMark.tsx",
  "/e2e/",
  "/test/",
];

const PALETTE_FAMILIES =
  "red|rose|amber|yellow|emerald|green|sky|blue|indigo|orange|purple|cyan|violet|slate|zinc|gray|fuchsia|teal|lime|pink|stone|neutral";

// A palette utility like text-red-500, bg-amber-500/10, border-rose-400,
// hover:text-emerald-300 — but not tokens (text-success) or greys via tokens.
const PALETTE_CLASS_PATTERN = new RegExp(
  `(?:^|[\\s"'\`:])(?:[a-z-]+:)*(?:text|bg|border|ring|fill|stroke|from|to|via|divide|outline|decoration|accent|shadow)-(?:${PALETTE_FAMILIES})-\\d{2,3}(?:/\\d{1,3})?`,
  "g",
);

// A hex colour inside a class attribute's arbitrary value: text-[#10b981],
// bg-[#f59e0b]/10, border-[#FF5A1F].
const HEX_CLASS_PATTERN = /\[#[0-9a-fA-F]{3,8}\]/g;

function isExcluded(path: string) {
  const normalized = path.split("\\").join("/");
  if (/\.(test|spec)\.[jt]sx?$/.test(normalized)) return true;
  return EXCLUDED_PATH_PARTS.some((part) => normalized.includes(part));
}

function collectSourceFiles(dir: string, out: string[] = []) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    const stats = statSync(path);
    if (stats.isDirectory()) {
      collectSourceFiles(path, out);
      continue;
    }
    if (!/\.(ts|tsx)$/.test(entry)) continue;
    if (isExcluded(path)) continue;
    out.push(path);
  }
  return out;
}

function countDrift() {
  let paletteClasses = 0;
  let hexInClasses = 0;
  const perFile = new Map<string, number>();
  let scanned = 0;

  for (const file of collectSourceFiles(SRC_ROOT)) {
    scanned += 1;
    const content = readFileSync(file, "utf8");
    const paletteMatches = content.match(PALETTE_CLASS_PATTERN)?.length ?? 0;
    const hexMatches = content.match(HEX_CLASS_PATTERN)?.length ?? 0;
    paletteClasses += paletteMatches;
    hexInClasses += hexMatches;
    if (paletteMatches + hexMatches > 0) {
      perFile.set(file, paletteMatches + hexMatches);
    }
  }

  return { paletteClasses, hexInClasses, total: paletteClasses + hexInClasses, perFile, scanned };
}

/**
 * The recorded baseline. Lower it whenever a migration lands; never raise it.
 * If this test fails on your change, you added a hardcoded colour — use the
 * theme tokens (text-success/destructive/warning/info, bg-card, text-muted,
 * border-border-dim, …) or the StatusLabel atom instead. See
 * docs/plans/active/theme-compliance-plan.md.
 */
/*
 * History: ~2,039 before the theme compliance plan; 1,231 recorded
 * 2026-08-10 after Phases 2 and 4 migrated the top offender screens and
 * extracted the movements/chart palettes; 1,052 recorded 2026-08-26.
 *
 * The 2026-08-26 drop is bookkeeping, not a migration. The count had been
 * 1,052 for some time while the baseline still read 1,231, leaving 179 units
 * of slack — room for that many new hardcoded colours to land without
 * anything failing. A ratchet with slack in it is not a ratchet, and the
 * palette work that should have lowered it left it alone deliberately.
 */
// 2026-09-12: the Night Heist arcade replacement removes 21 colour literals.
// 2026-09-29: every pill went (status-labels plan), and 89 colour literals with them: 772 → 683.
// 2026-10-07: the chat's code block took the theme's colours (4), and 2 left as slack were taken up: 683 → 677.
// 2026-10-08: the profile's Preferences tab lost its hand-drawn theme pictures (27): 677 → 650.
// 2026-10-08: the profile's AI Messaging Pool box went, its red warning with it (1): 650 → 649.
// 2026-12-17: the new look's rollout and its fresh check put Save, toasts, Calls, Governance, Profile and Ask Hakken's parts on the theme's colours: 599 → 515.
const DRIFT_BASELINE = ratchets.theme;

/**
 * Files allowed to keep a local `get*Color`-style helper. None now: the last,
 * the agent memory screen's operation colours, became a tone helper feeding
 * `StatusLabel` when the pills went (2026-09-29). A new helper anywhere is the
 * copy-paste pattern that produced eighteen divergent status colour maps —
 * extend `src/ui/components/screens/statusTone.ts` instead.
 */
const ALLOWED_COLOR_HELPER_FILES: string[] = [];

describe("status colour helpers stay consolidated", () => {
  it("no new local get*Color helpers appear outside the allowed files", () => {
    const helperPattern = /(?:function|const)\s+get[A-Z]\w*Color\b/;
    const offenders: string[] = [];

    for (const file of collectSourceFiles(SRC_ROOT)) {
      if (!helperPattern.test(readFileSync(file, "utf8"))) continue;
      const relative = file.replace(SRC_ROOT, "src").split("\\").join("/");
      if (!ALLOWED_COLOR_HELPER_FILES.includes(relative)) offenders.push(relative);
    }

    expect(offenders, "extend src/ui/components/screens/statusTone.ts instead of adding a local colour helper").toEqual([]);
  });
});

/**
 * Tailwind v4 only compiles classes it can see as literal text. The movement
 * demos build classes from palette constants at runtime (`bg-[${SALMON}]/10`),
 * which the scanner cannot see — the safelist comment in movementPalette.ts
 * is what keeps them compiled. This test fails when a component uses a
 * combination the safelist does not carry, which would otherwise ship as a
 * silently unstyled element.
 */


describe("theme drift ratchet", () => {
  it(`hardcoded colour count never rises above the baseline (${DRIFT_BASELINE})`, () => {
    const { total, perFile, scanned } = countDrift();

    // A ratchet asserting `total <= 1052` passes just as happily at zero, and
    // zero is what a broken walk returns. The count is the evidence; this is
    // the evidence that the count was taken. It counts the files read, not the
    // files with a colour left: once the admin pages took the theme's colours
    // (17 December 2026) only a handful still had one.
    expect(scanned, 'no files were scanned at all, so the baseline below is measuring nothing').toBeGreaterThan(500);

    if (total > DRIFT_BASELINE) {
      const worst = [...perFile.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([file, count]) => `  ${count}\t${file.replace(SRC_ROOT, "src")}`)
        .join("\n");
      throw new Error(
        `Theme drift rose to ${total} (baseline ${DRIFT_BASELINE}).\n` +
        `Use theme tokens or StatusLabel instead of hardcoded colours.\n` +
        `Worst files:\n${worst}`,
      );
    }

    expect(total).toBeLessThanOrEqual(DRIFT_BASELINE);
  });
});

/**
 * Words on a solid brand surface use `text-on-brand`, never `text-white`.
 *
 * Anthony chose a pale, near-colourless brand colour on 2026-10-03, and 65
 * buttons, counters and step numbers in 47 files wrote white words on it.
 * `--on-brand` turns dark when the brand colour is too pale for white
 * (`onBrandFor` in SystemSettingsContext); a literal white cannot.
 * A tint (`bg-brand/10`) is not a solid surface and is not checked.
 */
const SOLID_BRAND_WITH_WHITE = /(?<![\w-])(?:[a-z]+:)*bg-brand(?![\w/-])[^\n]*(?<![\w-])(?:[a-z]+:)*text-white(?![\w/-])|(?<![\w-])(?:[a-z]+:)*text-white(?![\w/-])[^\n]*(?<![\w-])(?:[a-z]+:)*bg-brand(?![\w/-])/;

describe("words on the brand colour", () => {
  it("never writes white words on a solid brand surface", () => {
    const offenders = collectSourceFiles(SRC_ROOT).flatMap((file) =>
      readFileSync(file, "utf8")
        .split("\n")
        .flatMap((line, index) => (SOLID_BRAND_WITH_WHITE.test(line) ? [`${file.replace(SRC_ROOT, "src")}:${index + 1}`] : [])),
    );
    expect(offenders).toEqual([]);
  });
});
