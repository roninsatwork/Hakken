import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { MAC_CHECKS_CONTEXT, changedPaths, isDocument, repoSlugOf, testedIsPushed } from "./mark-checked-on-mac.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

/** `git status --porcelain=v1 -z` output for the given entries. */
const porcelain = (...entries) => entries.map((entry) => `${entry}\0`).join("");

const sha = "dcdd3fa01437a7571e027d7c8a6b641437d616fc";

/**
 * The mark lets a release skip every check on GitHub, so the cases that must
 * NOT be marked matter more than the ones that must.
 */
describe("when a push is marked as checked on this computer", () => {
  it("marks the commit pushed when the folder tested is exactly that commit", () => {
    expect(testedIsPushed({ pushedSha: sha, headSha: sha, porcelainZ: "" })).toBe(true);
  });

  it("marks it when only documents beside it are changed or new", () => {
    const porcelainZ = porcelain(" M docs/index.md", "?? docs/end-user/hamptons-show.md", " M AGENTS.md", " M src/app/hamptons/README.md");
    expect(testedIsPushed({ pushedSha: sha, headSha: sha, porcelainZ })).toBe(true);
  });

  it("does not mark it when code beside it is changed, staged or new", () => {
    for (const entry of [" M src/app/page.tsx", "M  convex/schema.ts", "?? scripts/new.mjs", " M package.json", " D vitest.config.ts"]) {
      expect(testedIsPushed({ pushedSha: sha, headSha: sha, porcelainZ: porcelain(" M docs/index.md", entry) }), entry).toBe(false);
    }
  });

  it("does not mark it when a rename moves code, whichever side is the document", () => {
    expect(testedIsPushed({ pushedSha: sha, headSha: sha, porcelainZ: porcelain("R  docs/notes.md", "src/notes.ts") })).toBe(false);
    expect(testedIsPushed({ pushedSha: sha, headSha: sha, porcelainZ: porcelain("R  src/notes.ts", "docs/notes.md") })).toBe(false);
  });

  it("does not mark it when the folder tested is another commit, or nothing was named", () => {
    expect(testedIsPushed({ pushedSha: sha, headSha: "1".repeat(40), porcelainZ: "" })).toBe(false);
    expect(testedIsPushed({ pushedSha: "", headSha: sha, porcelainZ: "" })).toBe(false);
  });
});

describe("the documents-only rule", () => {
  it("counts docs/ and every .md file as a document, and nothing else", () => {
    expect(["docs/index.md", "docs/design/screens/a.png", "AGENTS.md", "src/x/README.md"].every(isDocument)).toBe(true);
    expect(["src/docs/page.tsx", "package.json", "scripts/a.mjs", "README.mdx", "md"].some(isDocument)).toBe(false);
  });

  it("reads paths with spaces and both sides of a rename", () => {
    expect(changedPaths(porcelain(" M docs/a b.md", "R  new.ts", "old.ts", "?? c.md"))).toEqual(["docs/a b.md", "new.ts", "old.ts", "c.md"]);
  });

  it("is the same rule the push check and the deploy use", () => {
    expect(read(".husky/pre-push")).toContain("grep -Ev '^docs/|\\.md$'");
    expect(read(".github/workflows/deploy.yml")).toContain("grep -Ev '^docs/|\\.md$'");
  });
});

describe("the push check and the deploy agree on the mark", () => {
  it("is left by the push check only after every step has passed", () => {
    const hook = read(".husky/pre-push");
    const passed = hook.indexOf("All checks passed");
    const marked = hook.indexOf("node scripts/mark-checked-on-mac.mjs");
    expect(passed).toBeGreaterThan(0);
    expect(marked).toBeGreaterThan(passed);
    expect(hook.slice(marked, hook.indexOf("\n", marked))).toContain("|| true");
  });

  it("is decided only after the smoke tests' rewritten next-env.d.ts is put back", () => {
    // The first push with the mark (2026-12-15) passed every check and was left
    // unmarked, because the file was put back only as the hook ended.
    const hook = read(".husky/pre-push");
    const smoke = hook.indexOf('run_step "Browser smoke tests"');
    const putBack = hook.indexOf('\n', hook.indexOf('cp "$next_env_saved" next-env.d.ts\n', smoke));
    const marked = hook.indexOf("node scripts/mark-checked-on-mac.mjs");
    expect(smoke).toBeGreaterThan(0);
    expect(hook.indexOf('cp "$next_env_saved" next-env.d.ts\n', smoke)).toBeGreaterThan(smoke);
    expect(putBack).toBeLessThan(marked);
  });

  it("is looked for by the deploy under the same name, with leave to read it", () => {
    const deploy = read(".github/workflows/deploy.yml");
    expect(deploy).toContain(`select(.context == "${MAC_CHECKS_CONTEXT}" and .state == "success")`);
    expect(deploy).toMatch(/^permissions:\n(?: {2}.*\n|\n)*? {2}statuses: read$/m);
  });

  it("finds the repository from the origin's address", () => {
    expect(repoSlugOf("https://github.com/roninsatwork/Hakken.git")).toBe("roninsatwork/Hakken");
    expect(repoSlugOf("git@github.com:roninsatwork/Hakken.git\n")).toBe("roninsatwork/Hakken");
    expect(repoSlugOf("https://gitlab.com/roninsatwork/Hakken.git")).toBeNull();
  });
});
