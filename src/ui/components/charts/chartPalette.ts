/**
 * Shared ordered series palette for dashboard charts (Recharts pies, bars,
 * lines). Colours are assigned to series by index; keep the order stable so
 * existing charts do not reshuffle.
 */

export const CHART_SERIES_VIOLET = "#8b5cf6";
export const CHART_SERIES_EMERALD = "#10b981";
export const CHART_SERIES_ROSE = "#f43f5e";
export const CHART_SERIES_BLUE = "#3b82f6";
export const CHART_SERIES_AMBER = "#f59e0b";
export const CHART_SERIES_TEAL = "#14b8a6";
export const CHART_SERIES_ORANGE = "#f97316";
export const CHART_SERIES_SLATE = "#94a3b8";

/** Lines drawn for rows ticked in a table, in the order ticked: All pages', Search Console's and Clarity's ticked lines. */
export const CHART_TICKED_SERIES = [CHART_SERIES_ORANGE, CHART_SERIES_BLUE, CHART_SERIES_VIOLET, CHART_SERIES_AMBER, CHART_SERIES_TEAL] as const;

/**
 * Canonical series order. Charts may slice or reorder for local needs.
 *
 * Ordered so no two adjacent series are a red/green pair. The owner cannot
 * tell red from green, and the previous order put emerald at index 1 directly
 * before rose at index 2 — the first two slices of every pie and the first two
 * bars of every stack, in the one combination he cannot read. The engagement
 * ramp below was designed around that from the start; this had not been.
 *
 * Reordering reshuffles the colours of existing charts once. That is the cost,
 * and it is worth paying: the alternative is a legend that only works for
 * other people.
 */
export const CHART_SERIES_PALETTE = [
  CHART_SERIES_VIOLET,
  CHART_SERIES_AMBER,
  CHART_SERIES_BLUE,
  CHART_SERIES_ROSE,
  CHART_SERIES_TEAL,
  CHART_SERIES_ORANGE,
  CHART_SERIES_SLATE,
  CHART_SERIES_EMERALD,
] as const;

/**
 * Six more, for a chart with more lines than the eight above: a shop's 13 channels drew Organic Search and Organic Social
 * in one orange (18 December 2026). Each was picked by measuring it against every colour before it, as everyone sees them
 * and as someone who can't tell red from green does, and each shows on the dark page and the light.
 */
export const CHART_SERIES_MORE = ["#b91a96", "#ad3a00", "#edb1fb", "#91d39f", "#4a9079", "#5751c9"] as const;

/** The home page on a map of a website's pages: white, as no classification's colour. */
export const MAP_HOME_COLOUR = "#ffffff";

/**
 * The admin dashboard's engagement ramp: no sign-in through five-plus
 * sessions, dark to light. Blue on purpose — the owner cannot tell red from
 * green, so intensity carries the scale and the grey marks absence.
 */
export const CHART_ENGAGEMENT_NONE = "#4d4d52";
export const CHART_ENGAGEMENT_RAMP = [
  "#256abf",
  "#3987e5",
  "#6da7ec",
  "#9ec5f4",
  "#cde2fb",
] as const;

/**
 * The words on a ramp's square (ga-channel-pages-plan.md CH9, ChannelMap):
 * near-black on the light end, white on the dark, in either theme — the
 * square's own shade decides, not the page's.
 */
export const CHART_RAMP_INK_ON_LIGHT = "#111111";
export const CHART_RAMP_INK_ON_DARK = "#f5f5f5";

/** How light a `#rrggbb` colour is to the eye, 0 to 1 (WCAG's relative luminance). */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const channel = parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * The words on a square painted in a palette colour (`FromToGrid`'s counts): the near-black or the white, whichever
 * stands out more on that colour, in either theme. Amber and teal take the near-black, as white on them can't be read.
 */
export function inkOn(colour: string): string {
  const own = luminance(colour);
  const contrast = (ink: string) => {
    const other = luminance(ink);
    return (Math.max(own, other) + 0.05) / (Math.min(own, other) + 0.05);
  };
  return contrast(CHART_RAMP_INK_ON_LIGHT) >= contrast(CHART_RAMP_INK_ON_DARK) ? CHART_RAMP_INK_ON_LIGHT : CHART_RAMP_INK_ON_DARK;
}

/** The dashboard's primary line/area series, and its muted comparator. */
export const CHART_PRIMARY_BLUE = "#3987e5";
export const CHART_COMPARATOR_GREY = "#8a8a90";

/**
 * How strongly a chart paints its colours, the same on every client screen. Anthony, 2 December 2026, on Visibility's
 * charts beside Search Console's and Google Analytics': "yes we can have different charts but the brightness needs to be
 * similar". Visibility's bands were painted at 35% and its lone lines sat on a 45% wash, so over the dark card orange read
 * brown and teal grey. A chart's own marks (its bars, lines and bands) are painted at or near full strength; only what
 * sits behind them is lighter. Every chart takes its strength from here, never a number of its own
 * (`src/chart-brightness-drift.test.ts`).
 */
export const CHART_STRENGTH = {
  /** Bands stacked one on another (Keywords' Organic positions): near full, with each band's edge at full. */
  band: 0.85,
  /** The wash under a line drawn alone, at the line, fading to `washEnd` at the axis: light, so the line stands out. */
  wash: 0.22,
  washEnd: 0.02,
  /** The link drawn between a figure's two strips (`HundredStrips`): a shadow joining two marks, not a mark itself. */
  link: 0.24,
  /**
   * A map's palest box and its strongest (`SiteTreemap`): its shade says how well a box does, so it never fades out. Most
   * of Site structure's boxes sit near the palest, which at 22%, and still at 40%, drew the map dark navy.
   */
  palestBox: 0.65,
  strongestBox: 1,
} as const;

/** A chart's line, and the thinner dashed line of an earlier period beside it. */
export const CHART_LINE_WIDTH = 2.25;
export const CHART_EARLIER_LINE_WIDTH = 1.5;

/**
 * Recharts prop colours for the board report. Kept as literal hex because the
 * report renders inside ChartExportWrapper: Tailwind v4 compiles opacity
 * shorthands to color-mix(in oklab, …), which html2canvas cannot parse, so
 * anything inside an export boundary paints from these values instead.
 */
export const CHART_EXPORT_BACKGROUND = "#0d0d0d";
export const CHART_AXIS_TICK = "#a3a3a3";
export const CHART_LEGEND_TEXT = "#888";
export const CHART_RISK_RED = "#ef4444";

/**
 * The printed reports' colours (docs/plans/active/insights-analyst-plan.md
 * §4.2, approved with the board report drawings 2026-10-11): the saved
 * look's light colours (`hakken.theme.json`) on paper, the cover in the
 * sidebar's dark, and you in orange against rivals in slate as on screen.
 */
export const PRINT_PALETTE = {
  paper: "#FCFCFC",
  ink: "#111111",
  secondary: "#666666",
  muted: "#999999",
  rule: "#E5E5E5",
  cover: "#18181A",
  coverInk: "white",
  coverAccent: "#E8E4DC",
  coverMuted: "#A1A1A6",
  you: CHART_SERIES_ORANGE,
  rival: CHART_SERIES_SLATE,
  good: "#10B981",
  bad: "#EF4444",
  watch: "#F59E0B",
} as const;

/**
 * The wiki map's kinds of page (WikiConstellation.tsx), each page drawn as a cloud of dots in its kind's colour. The
 * upstream framework's colours, with two changed for Anthony's red/green colour blindness on 2026-11-21
 * (wiki-sonae-catch-up-plan-2026-11-21.md, "The map's look"): Products gold, as amber read as the same brown as Issues,
 * and Policies raspberry, as violet turned into the same blue as Customers. Every pair stays at least 15 apart
 * (CIEDE2000) in normal, red-blind and green-blind sight, held by `constellationColours.test.ts`, and the key names every
 * kind in words, so colour never carries the meaning alone.
 */
export const WIKI_KIND_RGB: Record<string, readonly [number, number, number]> = {
  CUSTOMER: [57, 135, 229],
  CLIENT: [29, 84, 156],
  PRODUCT: [255, 170, 0],
  POLICY: [226, 54, 112],
  ISSUE: [217, 89, 38],
  GOAL: [158, 197, 244],
  SOURCE: [142, 142, 147],
};

