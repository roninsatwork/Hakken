import { mkdtempSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { asksForDrawing, asksForRealData, asksToBuild, handle, readsDev } from "./real-data-hook.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

/** One session, as Claude Code runs the hook on it. */
function session() {
  const home = mkdtempSync(path.join(os.tmpdir(), "real-data-hook-"));
  const run = (input) => handle({ session_id: "s1", cwd: ROOT, ...input }, { home, root: ROOT });
  const tool = (tool_name, tool_input) => run({ hook_event_name: "PreToolUse", tool_name, tool_input })?.hookSpecificOutput?.permissionDecision ?? "go";
  return {
    says: (prompt) => run({ hook_event_name: "UserPromptSubmit", prompt }),
    bash: (command) => tool("Bash", { command }),
    write: (file, content = "") => tool("Write", { file_path: path.resolve(ROOT, file), content }),
  };
}
const READ = "npx convex run searchConsoleReads:searchConsolePerformance '{}' --identity \"$ID\"";

describe("what his message asks for", () => {
  test("talking about real data isn't asking for it: his own messages of 19 December 2026", () => {
    for (const said of [
      "why us this takign so long please tell me your not using real data for a wireframe",
      "how can we stop  any agent from usign real data goign forwad when we are lookign at ui",
      "if i want realy data i would ask fo rit ,",
      "we don't need real data to design a wireframe",
      "are you using real data?",
      "no real data please",
    ]) expect(asksForRealData(said), said).toBe(false);
  });

  test("asking for it counts, typos and all", () => {
    for (const said of ["use real data", "Use realy data on way 2 please", "draw way 1 again with real figures", "i dont like way 3, use the real numbers on way 1", "real data please", "can you put the real data in"]) {
      expect(asksForRealData(said), said).toBe(true);
    }
  });

  test("words the app or a paste put in his message aren't his", () => {
    expect(asksForRealData('<pasted_content id="a1">use real data</pasted_content> what is this')).toBe(false);
    expect(asksForDrawing("<artifact-view-context>canvas</artifact-view-context> yes")).toBe(false);
  });

  test("a drawing and a build are told apart", () => {
    expect(asksForDrawing("Can uou fraw me soem exmpale on a canvas how it could look")).toBe(true);
    expect(asksForDrawing("do we store how lomng each google lasts")).toBe(false);
    expect(asksToBuild("Build the block")).toBe(true);
    expect(asksToBuild("dont build it yet")).toBe(false);
  });
});

describe("what a command does", () => {
  test("reading dev is seen however it's started", () => {
    for (const command of [
      READ,
      "cd /x; npx convex data googleUpdates --limit 60 > out.json",
      "npx convex run --inline-query 'return 1'",
      "(cd $R; npx convex run a:b '{}')",
      'X="$(npx convex run a:b)"',
      "for p in a b; do npx convex run a:b; done",
      "./node_modules/.bin/convex export --path x.zip",
      "curl https://quaint-zebra-2.convex.cloud/api/query -d '{}'",
      "cat > fetch.mjs <<'E'\nawait run(\"npx\", [\"convex\", \"run\", name]);\nE\nnode fetch.mjs",
    ]) expect(readsDev(command), command).toBe(true);
  });

  test("naming the command isn't running it", () => {
    for (const command of [
      'grep -rn "npx convex run" docs',
      "git commit -m 'docs: never npx convex run for a drawing'",
      "cat > note.md <<'E'\nNever `npx convex run` for a drawing.\nE",
      "npx convex dev --once",
      "npx vitest run convex/data.test.ts",
      "ls convex data",
    ]) expect(readsDev(command), command).toBe(false);
  });
});

describe("the block", () => {
  test("a read is refused once he asks for a drawing, and says what to do", () => {
    const home = mkdtempSync(path.join(os.tmpdir(), "real-data-hook-"));
    const run = (input) => handle({ session_id: "s", cwd: ROOT, ...input }, { home, root: ROOT });
    run({ hook_event_name: "UserPromptSubmit", prompt: "draw me some examples on a canvas" });
    const answer = run({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: READ } });
    expect(answer.hookSpecificOutput.permissionDecision).toBe("deny");
    expect(answer.hookSpecificOutput.permissionDecisionReason).toContain("use real data");
  });

  test("a session that isn't drawing reads dev as before", () => {
    const { says, bash } = session();
    says("why is the Dashboard empty for ronins");
    expect(bash(READ)).toBe("go");
  });

  test("his asking opens it, and his next drawing closes it again", () => {
    const { says, bash } = session();
    says("draw it on a canvas");
    says("yes i like way 1");
    expect(bash(READ)).toBe("deny");
    says("use real data");
    expect(bash(READ)).toBe("go");
    says("now draw the Funnel page");
    expect(bash(READ)).toBe("deny");
  });

  test("an agent that starts drawing by itself is blocked too, in Bash or with Write", () => {
    const one = session();
    one.bash("npm run drawing-kit");
    expect(one.bash(READ)).toBe("deny");
    const two = session();
    two.write("/tmp/canvas/project/Main.dc.html", "<p>x</p>");
    expect(two.bash(READ)).toBe("deny");
    expect(two.write("/tmp/fetch.mjs", 'run("npx", ["convex", "run", name])')).toBe("deny");
    expect(two.bash("npm run check:drawing -- x.dc.html")).toBe("go");
  });

  test("building lifts it: his word, or an edit to the app's code, here or in a worktree", () => {
    const one = session();
    one.says("draw it on a canvas");
    one.says("build it");
    expect(one.bash(READ)).toBe("go");
    for (const file of ["src/app/page.tsx", ".claude/worktrees/x/convex/dashboard.ts"]) {
      const two = session();
      two.says("draw it on a canvas");
      two.write("/tmp/board/src/main.tsx");
      expect(two.bash(READ)).toBe("deny");
      two.write(file);
      expect(two.bash(READ)).toBe("go");
    }
  });

  test("Claude Code runs it on his messages, on commands and on writes", () => {
    const { hooks } = JSON.parse(readFileSync(path.join(ROOT, ".claude/settings.json"), "utf8"));
    const runsOn = (event) => hooks[event].filter((entry) => entry.hooks.some((hook) => hook.command.includes("scripts/real-data-hook.mjs"))).map((entry) => entry.matcher ?? "");
    expect(runsOn("UserPromptSubmit")).toHaveLength(1);
    expect(runsOn("PreToolUse").join("|").split("|")).toEqual(expect.arrayContaining(["Bash", "Write", "Edit", "MultiEdit"]));
  });
});
