import { execFileSync } from "node:child_process";
import { existsSync, realpathSync, statSync } from "node:fs";
import path from "node:path";

// Only these ignored outputs can go with a checkout. In particular, keep
// .env files, exports, scratch work and other things Git can't bring back.
const generated = new Set([
  ".husky/_/", "node_modules/", ".next/", ".next-e2e/", ".next-arcade/", "coverage/",
  "playwright-report/", "test-results/", "tsconfig.tsbuildinfo", "tsconfig.arcade.tsbuildinfo",
]);
const day = 24 * 60 * 60 * 1000;

function git(cwd, ...args) {
  return execFileSync("/usr/bin/git", ["--no-optional-locks", ...args], {
    cwd, encoding: "utf8", maxBuffer: 16 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function openPaths() {
  const listing = execFileSync("lsof", ["-nP", "-Fn", "-u", String(process.getuid())], {
    encoding: "utf8", maxBuffer: 64 * 1024 * 1024,
  });
  const paths = listing.split("\n").filter(line => line.startsWith("n/")).map(line => line.slice(1));
  if (!paths.includes(realpathSync("."))) throw new Error("Could not verify open folders.");
  return paths;
}

function keepReason(dir, fields, cutoff, open, target) {
  if (fields.some(line => /^(locked|prunable)( |$)/.test(line))) return "locked or missing";
  const branch = fields.find(line => line.startsWith("branch refs/heads/"))?.slice(7);
  if (!branch || ["refs/heads/main", "refs/heads/dev"].includes(branch)) return "protected or detached";
  if (realpathSync(dir) !== dir || git(dir, "rev-parse", "--show-toplevel").trimEnd() !== dir) return "unexpected path";
  if (open.some(file => file === dir || file.startsWith(dir + path.sep))) return "in use";

  const meta = git(dir, "rev-parse", "--absolute-git-dir").trimEnd();
  if (["MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "BISECT_START", "rebase-apply", "rebase-merge", "sequencer", "index.lock"]
    .some(name => existsSync(path.join(meta, name)))) return "Git operation in progress";
  const activity = [dir, path.join(dir, ".git"), path.join(meta, "HEAD"), path.join(meta, "index")];
  if (existsSync(path.join(meta, "logs/HEAD"))) activity.push(path.join(meta, "logs/HEAD"));
  if (activity.some(file => statSync(file).mtimeMs > cutoff)) return "recent checkout or Git activity";

  const status = git(dir, "status", "--porcelain=v1", "-z", "--ignored", "--untracked-files=normal", "--ignore-submodules=none");
  if (status.split("\0").some(line => line && !(line.startsWith("!! ") && generated.has(line.slice(3))))) {
    return "local changes or files";
  }
  if (git(dir, "ls-files", "-v", "-z").split("\0").some(line => line && !line.startsWith("H "))) {
    return "files hidden from Git status";
  }

  const head = git(dir, "rev-parse", "HEAD").trim();
  if (!fields.includes("HEAD " + head) || git(dir, "symbolic-ref", "HEAD").trim() !== branch) return "checkout changed";
  try {
    git(dir, "merge-base", "--is-ancestor", head, target);
  } catch (error) {
    if (error.status === 1) return "not merged into GitHub's dev branch";
    throw error;
  }
  return null;
}

export function cleanWorktrees(root, { pushed, now = Date.now(), listOpen = openPaths } = {}) {
  root = realpathSync(root);
  const records = git(root, "worktree", "list", "--porcelain", "-z").split("\0\0");
  if (records.shift().split("\0")[0] !== "worktree " + root) throw new Error("Run from the primary checkout.");
  const parent = path.join(root, ".claude/worktrees");
  const target = git(root, "rev-parse", "--verify", "refs/remotes/origin/dev^{commit}").trim();
  if (pushed && pushed !== target) throw new Error("The pushed commit no longer matches origin/dev.");
  let open;
  const results = [];
  for (const record of records) {
    const [entry, ...fields] = record.split("\0");
    const dir = entry.slice("worktree ".length);
    if (!entry.startsWith("worktree ") || path.dirname(dir) !== parent) continue;
    open ??= listOpen();
    const reason = keepReason(dir, fields, now - day, open, target);
    if (!reason && pushed) git(root, "worktree", "remove", "--", dir);
    const action = reason ? "Kept (" + reason + ")" : pushed ? "Removed" : "Would remove";
    results.push(action + " " + dir);
  }
  return results;
}

if (import.meta.main) {
  const pushed = process.argv[2] === "--after-push" ? process.argv[3] : undefined;
  const results = cleanWorktrees(process.cwd(), { pushed });
  console.log(results.join("\n") || "No spare Hakken worktrees.");
}
