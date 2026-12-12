import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { cleanWorktrees } from "./clean-worktrees.mjs";

let root;
const git = (...args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: "pipe" }).trim();
const commit = dir => git("-C", dir, "-c", "user.name=Test", "-c", "user.email=test@example.com",
  "-c", "commit.gpgsign=false", "commit", "-qm", "Test", "--allow-empty");
let idle;
function checkout(name) {
  const dir = path.join(root, ".claude/worktrees", name);
  git("worktree", "add", "-q", "-b", name, dir);
  return dir;
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), "hakken tidy ")));
  git("init", "-q", "--initial-branch=dev", "--template=");
  git("config", "core.hooksPath", "/dev/null");
  writeFileSync(path.join(root, ".gitignore"), ".claude/worktrees/\n.env.local\nnode_modules/\n");
  git("add", ".gitignore");
  commit(root);
  const pushed = git("rev-parse", "HEAD");
  git("update-ref", "refs/remotes/origin/dev", pushed);
  idle = { now: Date.now() + 48 * 60 * 60 * 1000, listOpen: () => [], pushed };
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

test("previews first, then removes a merged checkout, keeping its branch and other locations", () => {
  const done = checkout("done");
  mkdirSync(path.join(done, "node_modules"));
  writeFileSync(path.join(done, "node_modules/cache"), "output");
  const outside = path.join(root, "elsewhere");
  git("worktree", "add", "-q", "-b", "outside", outside);
  expect(() => cleanWorktrees(root, { ...idle, pushed: "wrong" })).toThrow("no longer matches");
  expect(cleanWorktrees(root, { ...idle, pushed: undefined })).toEqual(["Would remove " + done]);
  expect(existsSync(done)).toBe(true);
  expect(cleanWorktrees(root, idle)).toEqual(["Removed " + done]);
  expect(existsSync(done)).toBe(false);
  expect(git("rev-parse", "refs/heads/done")).toBe(git("rev-parse", "HEAD"));
  expect(existsSync(outside)).toBe(true);
  expect(cleanWorktrees(root, idle)).toEqual([]);
});

test("keeps local work, private files, locks, detached heads and unmerged commits", () => {
  const dirs = ["edited", "new", "private", "locked", "detached", "unmerged"].map(checkout);
  writeFileSync(path.join(dirs[0], ".gitignore"), "edited");
  writeFileSync(path.join(dirs[1], "draft"), "new");
  writeFileSync(path.join(dirs[2], ".env.local"), "private");
  git("worktree", "lock", dirs[3]);
  git("-C", dirs[4], "switch", "--detach");
  commit(dirs[5]);
  const results = cleanWorktrees(root, idle);
  expect(results).toHaveLength(dirs.length);
  expect(results.every(line => line.startsWith("Kept"))).toBe(true);
  expect(dirs.every(dir => existsSync(dir))).toBe(true);
});

test("keeps a recent or open checkout and refuses to run from inside it", () => {
  const busy = checkout("busy");
  expect(cleanWorktrees(root, { pushed: idle.pushed, listOpen: () => [] })[0]).toContain("recent");
  expect(cleanWorktrees(root, { ...idle, listOpen: () => [path.join(busy, "file")] })[0]).toContain("in use");
  expect(() => cleanWorktrees(busy, idle)).toThrow("primary checkout");
  expect(existsSync(busy)).toBe(true);
});
