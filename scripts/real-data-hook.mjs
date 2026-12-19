// The real-data hook, run by Claude Code from .claude/settings.json (AGENTS.md, "Drawing And Building Screens").
//
// On 19 December 2026 Anthony asked to see an idea for one chart on a canvas. The agent read 22 answers from dev to draw
// it, though AGENTS.md already said to use stand-in figures, and he waited. He said "if i want realy data i would ask fo
// rit", asked how to stop any agent doing it again, and said "Build the block". So while an agent is drawing, a read of
// dev is refused until his own message asks for real data.
//
// - Drawing starts when his message asks for a drawing or names a canvas, or when the agent writes a board or a
//   canvas.json or runs the drawing kit.
// - It ends when his message says to build, or when the agent edits the app's own code: a built page is tested on real data.
// - Real data opens when his message asks for it. His next message that asks for a drawing without it closes it again.
//
// It catches `convex run`, `convex data` and `convex export`, a script that calls them, and a direct ask of a Convex
// address. It can't catch every way round, and Codex doesn't run hooks, so the written rule still stands.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isBoard, isCanvas } from "./words-hook.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// ─── What his message asks for ───────────────────────────────────────────────────────────────────────────────────────

/** His own words: what the app or a paste put in the message between tags is left out. */
export const ownWords = (prompt) => String(prompt ?? "").replace(/<([a-z][\w-]*)\b[^>]*>[\s\S]*?<\/\1>/gi, "\n").replace(/[’‘]/g, "'");

/** "real data", as he types it in a hurry: "realy data", "the real figures". */
const REAL = /\b(?:real+(?:l?y)?|actual|live)\s+(?:data|dta|figures|numbers)\b/i;
const ASKS = /\b(?:use|add|put|pull|bring|get|fetch|want|need|show|draw|give|with)\b/i;
/** A clause that talks about real data rather than asking for it. */
const TALKS = /\b(?:not|dont|never|stop|without|if|unless|why|how|instead|no real|do you|did you|are you|you use|you used)\b|n't\b/i;

/** Whether his message asks for real data. "How can we stop any agent from using real data" doesn't. */
export function asksForRealData(prompt) {
  return ownWords(prompt).split(/[.?!;,\n]|\bbut\b|\bthen\b/i).some((clause) => {
    if (!REAL.test(clause) || TALKS.test(clause)) return false;
    return ASKS.test(clause) || clause.trim().split(/\s+/).length <= 5;
  });
}

export const asksForDrawing = (prompt) => /\b(?:canvas|wire-?frames?|mock-?ups?|(?:re)?draw(?:ing|ings|n)?|sketch(?:es)?)\b/i.test(ownWords(prompt));
export const asksToBuild = (prompt) => /\b(?:build|implement)\b/i.test(ownWords(prompt)) && !/\b(?:dont|don't|do not|never|not)\s+(?:build|implement)\b/i.test(ownWords(prompt));

// ─── What a command does ─────────────────────────────────────────────────────────────────────────────────────────────

const DRAWS = /\bdrawing-kit\b|from-app\.mjs|copy-page\.js|check:drawing|check-drawing\.mjs|>>?\s*["']?[^\s"'|;&]*\.dc\.html/;
const READS = /(?:^|[\n;&|(`]|\$\(|\b(?:do|then|else|time|exec)\s)\s*(?:[A-Z_]+=\S+\s+)*(?:(?:npx|bunx|pnpm(?:\s+exec)?|yarn|npm\s+exec)\s+(?:--?\S+\s+)*)?(?:\S*\/)?convex(?:@\S+)?\s+(?:run|data|export)\b/;
const ASKS_ADDRESS = /\b(?:curl|wget)\b[^\n]*\.convex\.(?:cloud|site)\b/;
/** A script's own call: `run("npx", ["convex", "run", …])`, `exec("npx convex data …")`, or the client pointed at dev. */
const SCRIPT_READS = /["'`]convex["'`]\s*,\s*["'`](?:run|data|export)["'`]|["'`](?:npx\s+)?convex\s+(?:run|data|export)\b|new\s+Convex(?:Http)?Client\(/;
const IS_SCRIPT = /\.(?:m?[jt]sx?|cjs|py|sh)$/;

/** Whether a Bash command reads dev. Words about the command, in a commit message or a file being written, don't count. */
export function readsDev(command) {
  const text = String(command ?? "");
  const bodies = [];
  const bare = text.replace(/([^\n]*)<<-?\s*(["']?)(\w+)\2([^\n]*)\n([\s\S]*?)\n\s*\3(?=\n|$)/g, (_all, before, _quote, _word, rest, body) => {
    // A guide or a note may name the command; only a script's body runs it.
    if (!/\.mdx?\b/.test(`${before}${rest}`)) bodies.push(body);
    return `${before}${rest}`;
  });
  if (ASKS_ADDRESS.test(bare) || bodies.some((body) => SCRIPT_READS.test(body))) return true;
  const unquoted = bare.replace(/'[^']*'/g, "''").replace(/"(?:[^"\\]|\\.)*"/g, (quoted) => (/\$\(|`/.test(quoted) ? quoted : '""'));
  return READS.test(unquoted);
}

// ─── What the hook remembers for a session ───────────────────────────────────────────────────────────────────────────

const fileOf = (home, sessionId) => path.join(home, "drawing", `${String(sessionId).replace(/[^\w-]/g, "_")}.json`);

export function loadDrawing(home, sessionId) {
  const file = fileOf(home, sessionId);
  return { drawing: false, real: false, ...(existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {}) };
}

function remember(home, sessionId, was, next) {
  if (was.drawing === next.drawing && was.real === next.real) return;
  const file = fileOf(home, sessionId);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(next)}\n`);
}

const REFUSAL = [
  "You're drawing, and drawings use made-up figures (AGENTS.md, \"Drawing And Building Screens\").",
  "Anthony, 19 December 2026: \"if i want realy data i would ask fo rit\".",
  "",
  "Don't read dev for this, and don't look for another way to it. Make up figures that show the idea, and say on the canvas note that they're made up.",
  "If he does need real figures here, ask him. He can reply \"use real data\", and then this read will go through.",
  "If you're building the page now rather than drawing it, the block lifts once you edit the app's code under src/ or convex/, or once his message says to build.",
].join("\n");

/** What the hook answers for one event, or null to say nothing. */
export function handle(input, { home, root = ROOT }) {
  const was = loadDrawing(home, input.session_id);
  let next = was;
  let refuse = false;
  if (input.hook_event_name === "UserPromptSubmit") {
    const real = asksForRealData(input.prompt);
    if (asksForDrawing(input.prompt)) next = { drawing: true, real };
    else if (asksToBuild(input.prompt)) next = { drawing: false, real: was.real || real };
    else if (real) next = { ...was, real: true };
  } else if (input.hook_event_name === "PreToolUse" && input.tool_name === "Bash") {
    const command = input.tool_input?.command ?? "";
    if (DRAWS.test(command)) next = { ...was, drawing: true };
    refuse = readsDev(command);
  } else if (input.hook_event_name === "PreToolUse" && ["Write", "Edit", "MultiEdit"].includes(input.tool_name)) {
    const file = path.resolve(input.cwd ?? root, input.tool_input?.file_path ?? "");
    const inRepo = path.relative(root, file).split(path.sep).join("/").replace(/^\.claude\/worktrees\/[^/]+\//, "");
    if (isBoard(file) || isCanvas(file)) next = { ...was, drawing: true };
    else if (/^(?:src|convex)\//.test(inRepo)) next = { ...was, drawing: false };
    else if (IS_SCRIPT.test(file) && !/^scripts\//.test(inRepo)) refuse = SCRIPT_READS.test([input.tool_input?.content, input.tool_input?.new_string, ...(input.tool_input?.edits ?? []).map((edit) => edit.new_string)].filter(Boolean).join("\n"));
  }
  remember(home, input.session_id, was, next);
  if (!refuse || !next.drawing || next.real) return null;
  return { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: REFUSAL } };
}

async function main() {
  const { wordsHome } = await import("./words-read.mjs");
  const answer = handle(JSON.parse(readFileSync(0, "utf8") || "{}"), { home: wordsHome(ROOT) });
  if (answer) process.stdout.write(`${JSON.stringify(answer)}\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((error) => {
    process.stderr.write(`real-data hook: ${error.stack ?? error}\n`);
    process.exit(1);
  });
}
