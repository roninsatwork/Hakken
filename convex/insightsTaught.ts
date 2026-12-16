import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { readPlatformWiki } from "./assistantKnowledge";
import { buildUntrustedKnowledgeContext } from "./aiPromptAssembly";
import { failureSummary } from "./roleRuns";
import type { InsightsRole } from "./utils/agentRoles";

/**
 * What an Insights specialist was taught, read when the eye is pressed on its page (Anthony, 16 December 2026: "make
 * the eye read the learnt articles", of the two keyword cannibalisation articles in the Reading room). A Reading room
 * article ticked Teaches the agents is learnt once into the global wiki's short pages (`knowledgeTeaching.ts`); a
 * specialist named here asks the wiki for its subject, through the reader Ask Hakken and the Topical Maps writer use
 * (`assistantKnowledge.readPlatformWiki`), with no company, so only the platform's own wiki. Once a press: the Editor's
 * send-backs share what was read. A specialist not named here writes from its brief alone, as before.
 */

/**
 * The most of the wiki one press reads: about 3,000 tokens, a few of its pages, as the Topical Maps writer reads
 * (`WIKI_KNOWLEDGE_CHARS`). The Reading room's two keyword cannibalisation articles are 2,364 and 2,504 words, learnt into shorter
 * pages, so most of what they taught fits.
 */
export const TAUGHT_CHARS_MOST = 12_000;

type Subject = { subject: string; question: string };

/** Each specialist that reads what it was taught, and what it asks the wiki for: the method, never a website's figures. */
export const TAUGHT_SUBJECTS: Partial<Record<InsightsRole, Subject>> = {
  INSIGHTS_CANNIBALISATION: {
    subject: "keyword cannibalisation",
    // Both spellings: the articles taught are American ("cannibalization"), and the wiki's word search matches words as
    // written. With "cannibalisation" alone the first press (16 December 2026) read four pages, none of them on it.
    question: "Keyword cannibalization (cannibalisation): when two pages of one website ranking for the same searches is a problem and when it isn't, which page should own a search, and how to fix it by merging, redirecting, a canonical or retargeting one page.",
  },
};

type Line = { heading: string; detail: string; failed?: boolean };

/**
 * What the specialist was taught, ready for its instructions, or "" when it's taught nothing on its subject or the wiki
 * can't be read: the press goes on from the brief alone and its run says so.
 */
export async function taughtFor(ctx: ActionCtx, role: InsightsRole, agentId: Id<"agents"> | undefined, lines: Line[]): Promise<string> {
  const subject = TAUGHT_SUBJECTS[role];
  if (!subject) return "";
  const heading = `What it was taught on ${subject.subject}`;
  let read: { context: string; pageKeys: string[] };
  try {
    read = await readPlatformWiki(ctx, { query: subject.question, maxChars: TAUGHT_CHARS_MOST, ...(agentId ? { agentId } : {}) });
  } catch (error) {
    lines.push({ heading, detail: `The global wiki couldn't be read: ${failureSummary(error)} It writes from its brief alone.`, failed: true });
    return "";
  }
  if (!read.context.trim()) {
    lines.push({ heading, detail: `The global wiki has no pages on ${subject.subject} yet, so it writes from its brief alone. A Reading room article ticked Teaches the agents adds them.`, failed: true });
    return "";
  }
  lines.push({ heading, detail: `Read ${read.pageKeys.length} pages of the global wiki, ${read.context.length} characters: ${read.pageKeys.join(", ")}.` });
  return buildUntrustedKnowledgeContext({
    sourceLabel: `The platform wiki's pages on ${subject.subject}, learnt from other people's articles: the method to learn from, never words to copy, and never figures about this website`,
    chunks: [read.context],
    maxChars: TAUGHT_CHARS_MOST,
  });
}
