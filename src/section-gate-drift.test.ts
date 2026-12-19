import path from "path";
import { describe, expect, test } from "vitest";
import { MENU_FEATURE_KEYS, type MenuFeature } from "@/convex/utils/coreModules";
import { readRepoFile, relativePath, repoRoot, walkRepoFiles } from "@/src/test/driftUtils";

/**
 * A switched-off section is refused on the server, not only hidden
 * (docs/plans/active/features-switches-plan-2026-11-21.md, phase 2). Every
 * client-callable function that only a section's pages show is declared with
 * `moduleQuery`, `moduleMutation` or `moduleAction`, naming that section with
 * `module: MENU_FEATURES.<section>`, so a company with the section off is refused
 * whatever calls it. A function two sections' pages show names both and stays
 * open while either is on.
 *
 * The pages decide, by what they import. A file that calls `api.x.y` is shown on
 * every page that imports it, however many files away: a chart part kept in
 * `/app/analytics/` that Search Console's pages also import is shown in both.
 * Where the file sits says nothing. Sorting by folder got 21 functions wrong on
 * the day this came in. A function any page that stays open shows (the
 * Dashboard, Usage, Ask Hakken) is left open, because refusing it would break
 * that page for a company with the section off. Admin pages don't count either
 * way, since super admins and platform readers pass every switch. Type-only
 * imports show nothing and tests are not pages.
 *
 * A function in a section's own files that no page shows yet is that
 * section's too, so a new read can't be left open until a screen arrives.
 */

const ROUTE_SECTIONS: Record<string, MenuFeature> = {
  sites: "visibility",
  "keyword-research": "visibility",
  "generative-search": "generativeSearch",
  "search-console": "searchConsole",
  "bing-webmaster": "bingWebmaster",
  analytics: "googleAnalytics",
  clarity: "clarity",
  "hakken-tasks": "hakkenTasks",
};

/**
 * Settings' copies of a section's tracked pages (docs/plans/active/clients-mix-build-plan-2026-12-05.md): Tracked searches
 * and Tracked websites are Visibility's, Tracked questions Generative Search's. Each folder's layout closes the copy with
 * its section (`TrackedSectionGate`), so what it shows is that section's. The last test holds each layout to that gate.
 */
const SETTINGS_TRACKED = "src/app/(dashboard)/app/settings/websites/[siteId]/(tracked)/";
const SETTINGS_COPIES: Record<string, MenuFeature> = {
  "tracked-searches": "visibility",
  "tracked-websites": "visibility",
  "tracked-questions": "generativeSearch",
};

/**
 * A website's Settings pages that only one section uses, closed with it by their layout's `CapabilityGate`: Key topics are
 * Insights' (docs/plans/active/key-topics-hidden-without-insights-plan-2026-12-19.md).
 */
const SETTINGS_SITE = "src/app/(dashboard)/app/settings/websites/[siteId]/";
const SETTINGS_PAGES: Record<string, MenuFeature> = { topics: "insights" };

/** The section a page or layout is in: its route's, a Settings copy's, or the one a Settings page is for. */
function sectionOfPage(page: string): MenuFeature | undefined {
  const route = ROUTE_SECTIONS[page.match(/^src\/app\/\(dashboard\)\/app\/([^/]+)\//)?.[1] ?? ""];
  if (route) return route;
  if (page.startsWith(SETTINGS_TRACKED)) return SETTINGS_COPIES[page.slice(SETTINGS_TRACKED.length).split("/")[0] ?? ""];
  return page.startsWith(SETTINGS_SITE) ? SETTINGS_PAGES[page.slice(SETTINGS_SITE.length).split("/")[0] ?? ""] : undefined;
}

/** A section's own files, by name, for the functions no page shows yet. */
const FILE_SECTIONS: [RegExp, MenuFeature][] = [
  [/^googleAnalytics[A-Z]/, "googleAnalytics"],
  [/^searchConsole[A-Z]/, "searchConsole"],
  [/^bingWebmaster[A-Z]/, "bingWebmaster"],
  [/^clarity([A-Z]|$)/, "clarity"],
  [/^(site[A-Z]|keywordResearch)/, "visibility"],
  [/^generativeSearch([A-Z]|$)/, "generativeSearch"],
];

/**
 * Pages that stay open but draw each source's part only while that source is switched on, so what a part's file shows is
 * that section's, not the open page's. The client Dashboard's sections (docs/plans/active/dashboard-way-1-plan-2026-11-21.md),
 * and Insights → Pages → a page's Google Analytics, Clarity and Generative Search parts (insights-pages-plan-2026-12-15.md;
 * Insights reads each section's own figures, drawn only while the company has that section). The last test but two holds
 * each page to drawing each part behind its switch (`switchOf`), and their own tests show they hide them
 * (`src/app/(dashboard)/app/frontPage.test.tsx`, `src/app/(dashboard)/app/insights/pagesLook.test.tsx`).
 */
const DASHBOARD_PAGE = "src/app/(dashboard)/app/page.tsx";
const INSIGHTS_PAGE = "src/app/(dashboard)/app/insights/[siteId]/pages/page/page.tsx";
const SWITCHED_PAGES: Record<string, { parts: Record<string, MenuFeature>; switchOf: (section: MenuFeature) => string }> = {
  [DASHBOARD_PAGE]: {
    parts: {
      "src/app/(dashboard)/app/_dashboard/DashboardSearchConsole.tsx": "searchConsole",
      "src/app/(dashboard)/app/_dashboard/DashboardGoogleAnalytics.tsx": "googleAnalytics",
      "src/app/(dashboard)/app/_dashboard/DashboardVisibility.tsx": "visibility",
      "src/app/(dashboard)/app/_dashboard/DashboardClarity.tsx": "clarity",
      "src/app/(dashboard)/app/_dashboard/DashboardBing.tsx": "bingWebmaster",
    },
    switchOf: (section) => `on(MENU_FEATURES.${section})`,
  },
  [INSIGHTS_PAGE]: {
    parts: {
      "src/app/(dashboard)/app/analytics/_components/ConversionExplorer.tsx": "googleAnalytics",
      "src/app/(dashboard)/app/clarity/_components/ClarityScrollDays.tsx": "clarity",
      "src/app/(dashboard)/app/insights/_components/pages/PageCitations.tsx": "generativeSearch",
    },
    // The page's `sections` say which are on for the company and connected (`sectionsOf` in insightsPagesRead.ts).
    switchOf: (section) => `sections.${({ googleAnalytics: "analytics", clarity: "clarity", generativeSearch: "generative" } as Partial<Record<MenuFeature, string>>)[section] ?? section}`,
  },
};

const CLIENT_BUILDERS = /^(tenantQuery|tenantMutation|tenantAction|adminQuery|adminMutation|adminAction|moduleQuery|moduleMutation|moduleAction)$/;

const files = [...walkRepoFiles(path.join(repoRoot, "src"), new Set([".ts", ".tsx"])), ...walkRepoFiles(path.join(repoRoot, "convex"), new Set([".ts"]))]
  .map((file) => relativePath(file).replaceAll(path.sep, "/"))
  .filter((file) => !file.startsWith("convex/_generated/"));
const known = new Set(files);
const text = new Map(files.map((file) => [file, readRepoFile(file)]));
const pageFiles = files.filter((file) => file.startsWith("src/") && !/\.test\.tsx?$/.test(file) && !file.startsWith("src/test/"));

function resolveImport(from: string, specifier: string): string | null {
  const base = specifier.startsWith("@/") ? specifier.slice(2) : specifier.startsWith(".") ? path.posix.normalize(path.posix.join(path.posix.dirname(from), specifier)) : null;
  if (!base) return null;
  return ["", ".ts", ".tsx", "/index.ts", "/index.tsx"].map((ending) => base + ending).find((candidate) => known.has(candidate)) ?? null;
}

/** Value imports only: `import type` shows nothing on a page. */
const IMPORT = /^(?:import|export)(\s+type)?\s+[\w*{}\s,$]+?\s+from\s*["']([^"']+)["']|^import\s*["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/gm;
const importsOf = new Map(pageFiles.map((file) => [file, [...(text.get(file) ?? "").matchAll(IMPORT)]
  .filter((match) => !match[1])
  .map((match) => resolveImport(file, match[2] ?? match[3] ?? match[4] ?? ""))
  .filter((target): target is string => target !== null && target.startsWith("src/"))]));

/** For every file, the sections whose pages show it and the open pages that do. */
const shownOn = new Map(pageFiles.map((file) => [file, { sections: new Set<MenuFeature>(), open: new Set<string>() }]));
for (const page of pageFiles.filter((file) => /^src\/app\/(.*\/)?(page|layout)\.tsx?$/.test(file) && !file.startsWith("src/app/(dashboard)/admin/"))) {
  const pageSection = sectionOfPage(page);
  // Each file with the section it's shown on: the page's, or, past one of the Dashboard's switched parts, that part's.
  const seen = new Set([`${page}|${pageSection ?? ""}`]);
  const stack: Array<[string, MenuFeature | undefined]> = [[page, pageSection]];
  for (let item = stack.pop(); item !== undefined; item = stack.pop()) {
    const [file, section] = item;
    const where = shownOn.get(file);
    if (section) where?.sections.add(section);
    else where?.open.add(page);
    for (const next of importsOf.get(file) ?? []) {
      const nextSection = section ?? SWITCHED_PAGES[page]?.parts[next];
      const key = `${next}|${nextSection ?? ""}`;
      if (!seen.has(key)) {
        seen.add(key);
        stack.push([next, nextSection]);
      }
    }
  }
}

/** Who calls each `api.<module>.<function>`. */
const callersById = new Map<string, string[]>();
for (const file of pageFiles) {
  for (const match of (text.get(file) ?? "").matchAll(/\bapi\.([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)*)\.([A-Za-z0-9_]+)\b/g)) {
    const id = `${match[1]}.${match[2]}`;
    callersById.set(id, [...(callersById.get(id) ?? []), file]);
  }
}

type Declaration = { id: string; name: string; file: string; builder: string; declared: MenuFeature[] };

const declarations: Declaration[] = files
  .filter((file) => file.startsWith("convex/") && !/\.test\.ts$/.test(file))
  .flatMap((file) => {
    const moduleName = file.slice("convex/".length).replace(/\.ts$/, "").replaceAll("/", ".");
    return [...(text.get(file) ?? "").matchAll(/^export const (\w+) = (\w+)\(\{\n(?:\s*module: ([^\n]+),\n)?/gm)]
      .filter((match) => CLIENT_BUILDERS.test(match[2] ?? ""))
      .map((match) => ({
        id: `${moduleName}.${match[1]}`,
        name: match[1] ?? "",
        file,
        builder: match[2] ?? "",
        declared: [...(match[3] ?? "").matchAll(/MENU_FEATURES\.(\w+)/g)].map((one) => one[1] as MenuFeature),
      }));
  });

function expectedOf(declaration: Declaration): { sections: MenuFeature[]; open: string[] } {
  const sections = new Set<MenuFeature>();
  const open = new Set<string>();
  for (const caller of callersById.get(declaration.id) ?? []) {
    shownOn.get(caller)?.sections.forEach((section) => sections.add(section));
    shownOn.get(caller)?.open.forEach((page) => open.add(page));
  }
  if (sections.size === 0 && open.size === 0) {
    const own = FILE_SECTIONS.find(([pattern]) => pattern.test(path.basename(declaration.file, ".ts")))?.[1];
    if (own) sections.add(own);
  }
  return { sections: MENU_FEATURE_KEYS.filter((key) => sections.has(key)), open: [...open] };
}

const builderFor = (builder: string) => (builder.startsWith("module") ? builder : builder.replace(/^(tenant|admin)/, "module"));

describe("a switched-off section is refused on the server", () => {
  test("the scan finds the pages and the sections' functions, so it can't pass by reading nothing", () => {
    expect(declarations.length).toBeGreaterThan(500);
    expect(declarations.filter((one) => one.declared.length > 0).length).toBeGreaterThan(250);
    expect([...shownOn.values()].filter((where) => where.sections.has("searchConsole")).length).toBeGreaterThan(50);
  });

  test("every function only a section's pages show names exactly those sections", () => {
    const faults = declarations.flatMap((declaration) => {
      const { sections, open } = expectedOf(declaration);
      if (open.length > 0 || sections.length === 0 || sections.join() === declaration.declared.join()) return [];
      const wanted = sections.map((key) => `MENU_FEATURES.${key}`);
      return [`${declaration.file}: ${declaration.name} is shown only on ${sections.join(" and ")} pages, so declare it with ${builderFor(declaration.builder)} and module: ${wanted.length > 1 ? `[${wanted.join(", ")}]` : wanted[0]}`];
    });
    expect(faults, faults.join("\n")).toEqual([]);
  });

  test("no function a page that stays open shows is switched off with a section", () => {
    const faults = declarations.flatMap((declaration) => {
      const { open } = expectedOf(declaration);
      if (declaration.declared.length === 0 || open.length === 0) return [];
      return [`${declaration.file}: ${declaration.name} names ${declaration.declared.join(", ")} but ${open[0]} shows it, and that page stays open when the section is off`];
    });
    expect(faults, faults.join("\n")).toEqual([]);
  });

  test("the Dashboard and a page's Insights page draw each source's part only behind that source's switch", () => {
    const faults = Object.entries(SWITCHED_PAGES).flatMap(([page, { parts, switchOf }]) => {
      const text = readRepoFile(page);
      return Object.entries(parts).flatMap(([file, section]) => {
        const name = path.posix.basename(file).replace(/\.tsx$/, "");
        const imported = new RegExp(`import \\{([^}]+)\\} from "[^"]*/${name}";`).exec(text);
        if (!imported) return [`${page} no longer imports ${name}: take it out of SWITCHED_PAGES`];
        const names = imported[1].split(",").map((one) => one.trim()).filter(Boolean);
        // Every place a part is drawn sits inside `<switch> ? ( … ) : null`.
        const on = switchOf(section).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const switched = [...text.matchAll(new RegExp(`${on} \\? \\(([\\s\\S]*?)\\) : null\\}?\\n`, "g"))].map((match) => match[1]).join("\n");
        return names.flatMap((one) => {
          const drawn = text.split(`<${one}`).length - 1;
          const behind = switched.split(`<${one}`).length - 1;
          return drawn === 0 || drawn !== behind ? [`${page}: <${one}> is drawn outside ${switchOf(section)}`] : [];
        });
      });
    });
    expect(faults, faults.join("\n")).toEqual([]);
  });

  test("Settings' copy of a section's tracked page closes with that section", () => {
    const faults = Object.entries(SETTINGS_COPIES).flatMap(([folder, section]) => {
      const layout = `${SETTINGS_TRACKED}${folder}/layout.tsx`;
      if (!known.has(layout)) return [`${layout} is missing: Settings' copy of ${folder} must close with ${section}`];
      return readRepoFile(layout).includes(`<TrackedSectionGate section={MENU_FEATURES.${section}}>`) ? [] : [`${layout} doesn't close with MENU_FEATURES.${section}`];
    });
    // Every tracked folder in Settings is one the check knows, so a new copy can't sit outside a section's gate.
    const folders = new Set(files.filter((file) => file.startsWith(SETTINGS_TRACKED)).map((file) => file.slice(SETTINGS_TRACKED.length).split("/")).filter((parts) => parts.length > 1).map((parts) => parts[0]));
    for (const folder of folders) if (!(folder in SETTINGS_COPIES)) faults.push(`${SETTINGS_TRACKED}${folder} isn't in SETTINGS_COPIES: name its section`);
    expect(faults, faults.join("\n")).toEqual([]);
  });

  test("a Settings page only one section uses closes with that section, and its menu leaves it out", () => {
    const menu = readRepoFile(`${SETTINGS_SITE}layout.tsx`);
    const faults = Object.entries(SETTINGS_PAGES).flatMap(([folder, section]) => {
      const layout = `${SETTINGS_SITE}${folder}/layout.tsx`;
      const gated = known.has(layout) && readRepoFile(layout).includes(`<CapabilityGate moduleKey={MENU_FEATURES.${section}}>`);
      const hidden = menu.includes(`...(on(MENU_FEATURES.${section}) ? [{ id: "${folder}"`);
      return [...(gated ? [] : [`${layout} doesn't close with MENU_FEATURES.${section}`]), ...(hidden ? [] : [`the side menu shows ${folder} with ${section} off`])];
    });
    expect(faults, faults.join("\n")).toEqual([]);
  });

  test("the eye checks the section of the screen it was pressed on", () => {
    const eye = readRepoFile("convex/seesAsk.ts");
    // Both the press and the answer read go through the one check, which skips only a section with no switch (the Dashboard's).
    expect(eye.match(/requireEyeSectionOn\(ctx, screen\.section\)/g)?.length ?? 0).toBe(2);
    expect(eye).toMatch(/const feature = SEES_SECTION_FEATURE\[section\];\s*if \(feature\) await requireSectionOn\(ctx, feature\);/);
  });
});
