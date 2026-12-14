#!/usr/bin/env node
/**
 * Marks a commit on GitHub as checked on the Mac, once its push to dev has
 * passed every step of .husky/pre-push: guards, types, lint, the tests with
 * coverage, the coverage limits and the browser smoke tests. The deploy to main
 * (.github/workflows/deploy.yml) then trusts the mark and does not run the same
 * checks again on one slow GitHub machine. It still audits and builds before
 * anything ships.
 *
 * Copied from Conterra, which added it on 1 December 2026, the same day as
 * Sonae, 14 December, so all three work alike (Anthony: "so we have parity
 * across all 3"). That day a Sonae release spent 18½ minutes on GitHub
 * running the tests its Mac had passed in two.
 *
 * Marked only when what was tested is the commit pushed: the commit is HEAD,
 * and nothing beside it is changed or new except documents (docs/ and every
 * .md). Documents follow the rule the hook, socket-security.yml and the deploy
 * already share: a change to documents alone never needs the checks. Anything
 * else and nothing is marked, so the deploy runs every check itself, the safe
 * way to be wrong.
 *
 * The hook runs before the push, when GitHub does not have the commit yet, so
 * the mark is left by a small process in the background that waits for the
 * commit to arrive (up to 3 minutes), then marks it and stops. It leaves the
 * mark with the GitHub command line tool (gh), as Conterra and Hakken do. When gh
 * is not signed in nothing is marked, and the deploy runs every check itself.
 *
 *   node scripts/mark-checked-on-mac.mjs <sha>                       from the hook
 *   node scripts/mark-checked-on-mac.mjs --wait <sha> <owner/repo>   the background part
 */

import { execFileSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

/** The name the mark has on GitHub. deploy.yml looks for exactly this. */
export const MAC_CHECKS_CONTEXT = "mac-checks";
export const MAC_CHECKS_DESCRIPTION = "Guards, types, lint, the tests with coverage and the browser smoke tests passed on the Mac";

const WAIT_TRIES = 36;
const WAIT_MS = 5_000;

/** A document, by the rule .husky/pre-push, socket-security.yml and deploy.yml share: ^docs/ or \.md$. */
export const isDocument = (path) => /^docs\//.test(path) || /\.md$/.test(path);

/**
 * The paths `git status --porcelain=v1 -z` reports: changed, staged and new
 * files, not ignored ones. A rename or copy names both its new and old path.
 */
export function changedPaths(porcelainZ) {
  const parts = porcelainZ.split("\0").filter(Boolean);
  const paths = [];
  for (let i = 0; i < parts.length; i += 1) {
    const entry = parts[i];
    const status = entry.slice(0, 2);
    paths.push(entry.slice(3));
    if (/[RC]/.test(status) && i + 1 < parts.length) {
      i += 1;
      paths.push(parts[i]);
    }
  }
  return paths;
}

/** Whether the checks that just passed tested the commit being pushed. */
export function testedIsPushed({ pushedSha, headSha, porcelainZ }) {
  if (!pushedSha || pushedSha !== headSha) return false;
  return changedPaths(porcelainZ).every(isDocument);
}

/** "owner/repo" from the origin's address, or null when it is not on GitHub. */
export function repoSlugOf(remoteUrl) {
  const match = /github\.com[:/]([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/.exec(remoteUrl.trim());
  return match ? `${match[1]}/${match[2]}` : null;
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8" });

function markFromHook(pushedSha) {
  const headSha = git("rev-parse", "HEAD").trim();
  const porcelainZ = git("status", "--porcelain=v1", "-z");
  if (!testedIsPushed({ pushedSha, headSha, porcelainZ })) {
    console.log("Not marked as checked on this computer: the folder tested had changes beyond documents, or is not the commit pushed. The deploy to main will run every check on GitHub.");
    return;
  }
  const slug = repoSlugOf(git("remote", "get-url", "origin"));
  if (!slug) return;
  const waiter = spawn(process.execPath, [fileURLToPath(import.meta.url), "--wait", pushedSha, slug], { detached: true, stdio: "ignore" });
  waiter.unref();
  console.log(`${pushedSha.slice(0, 9)} will be marked as checked on this computer once GitHub has it, so its deploy to main skips the same checks.`);
}

async function markOnGitHub(sha, slug) {
  for (let attempt = 0; attempt < WAIT_TRIES; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
    try {
      execFileSync("gh", [
        "api", `repos/${slug}/statuses/${sha}`,
        "-f", "state=success",
        "-f", `context=${MAC_CHECKS_CONTEXT}`,
        "-f", `description=${MAC_CHECKS_DESCRIPTION}`,
      ], { stdio: "ignore" });
      return;
    } catch {
      // GitHub does not have the commit yet, or is busy: try again shortly.
    }
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const [first, second, third] = process.argv.slice(2);
  if (first === "--wait") await markOnGitHub(second, third);
  else markFromHook(first ?? "");
}
