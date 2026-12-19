import { parseTranslation } from "./contentTranslator";
import { LIBRARY_MAX_SUMMARY_LENGTH } from "./libraryPage";
import { FEWEST_WORDS, MOST_READING_AGE, readingAge, writingFaults } from "./writingRules";

/**
 * A Reading room article's summary, its TL;DR, in Hakken's house style (docs/developer/writing-guide.md). Hakken's AI
 * writes it from the article's words (`libraryArticleWriter.ts`), so it is Hakken's own writing and meets the same rules
 * as every other line a client reads. On 17 December 2026 every saved summary on dev read at age 17.7 to 23.5. Jono
 * Alderson's "Why should you win?" began "Standard SEO checklists no longer guarantee success when every competitor is
 * following the same playbook", at age 20.4, with a colon and a comma before the "and" ending a list. Anthony agreed the
 * fix that day, with that article as the example: the writer is told the rules, every summary is measured, and one that
 * breaks a rule goes back. No database here, and no model: the writer's model is handed in, so this is tested without one.
 */

/** Hakken's reading age (AGENTS.md, the writing guide): a summary over it goes back to the writer. */
export const ARTICLE_SUMMARY_READING_AGE = 12;
/** Asks in all: the first, and two more when the summary breaks a rule. */
export const ARTICLE_SUMMARY_ASKS = 3;

/** What the writer is told, every time it is asked. */
export const ARTICLE_SUMMARY_INSTRUCTIONS = [
  "You write for the readers of an SEO and AI search platform for people who run websites.",
  "You are given an article from another website: its title, its publication and its words.",
  `Write "summary": what the article says, in your own words, in three or four short sentences and at most ${LIBRARY_MAX_SUMMARY_LENGTH} characters.`,
  `Write at a reading age of ${ARTICLE_SUMMARY_READING_AGE}, in everyday words, as you would say it to someone who runs a small business. Keep a standard SEO term, such as topical authority or E-E-A-T, as it is.`,
  "One idea a sentence. Never join two ideas with a colon, a semicolon or a dash. Write two sentences instead. Never use an em dash.",
  "Never put a comma before the \"and\" or \"or\" that ends a list. Write \"a brand people trust and a good experience\", never \"a brand people trust, and a good experience\".",
  "Never copy or quote the article's sentences: it is someone else's writing, shown in full below yours.",
  'Reply with only a JSON object with the one string key "summary", and nothing else.',
].join(" ");

/** The article as the writer reads it: `words` already cut to what it may read. */
export type SummaryArticle = { title: string; publication: string; words: string };

/** A summary held to the rules: its reading age, every rule it broke in words the writer can be sent back, and `soft` when its only fault is an age from 12 to 14. */
export type SummaryCheck = { summary: string; age: number | null; faults: string[]; soft: boolean };

const QUOTED = /"[^"]*"|“[^”]*”|‘[^’]*’/g;
const sentencesOf = (text: string) => text.split(/(?<=[.!?])\s+/).map((part) => part.trim()).filter(Boolean);
const LIST_COMMA_FIX = "No comma before the \"and\" or \"or\" that ends a list.";

/**
 * A comma before the "and" or "or" that ends a list, however long the list's items. The screens' own check
 * (`writingRules.ts`) only sees lists of one or two words an item, so it missed Jono Alderson's "a trusted brand, and a
 * great experience". This one reads a sentence with two commas or more, the last before "and" or "or", as a list. A
 * sentence like "In May, visits fell, and sales rose" is caught too, and going back for it costs only the comma.
 */
function listComma(text: string): boolean {
  return sentencesOf(text.replace(QUOTED, "“…”")).some((sentence) => {
    const commas = [...sentence.matchAll(/,\s+/g)];
    return commas.slice(1).some((comma) => /^(?:and|or)\s/i.test(sentence.slice((comma.index ?? 0) + comma[0].length)));
  });
}

/** A summary held to the writing guide's checks, the list comma and Hakken's reading age of 12. */
export function checkArticleSummary(text: string): SummaryCheck {
  const summary = text.trim();
  if (!summary) return { summary, age: null, faults: ["There was no summary."], soft: false };
  const faults: string[] = [];
  if (summary.length > LIBRARY_MAX_SUMMARY_LENGTH) faults.push(`It is ${summary.length} characters long. Keep it to ${LIBRARY_MAX_SUMMARY_LENGTH} at most.`);
  // The guide's checks stop at an age of 14; the summary is held to 12 just below, so only that one is said.
  const broken = writingFaults(summary).filter((fault) => fault.rule !== "reading-age");
  faults.push(...broken.map((fault) => fault.fix));
  if (!broken.some((fault) => fault.rule === "oxford-comma") && listComma(summary)) faults.push(LIST_COMMA_FIX);
  const words = summary.match(/[A-Za-z0-9'’]+/g)?.length ?? 0;
  const age = words >= FEWEST_WORDS ? readingAge(summary) : null;
  const old = age !== null && age > ARTICLE_SUMMARY_READING_AGE;
  if (old) {
    const hardest = sentencesOf(summary).map((sentence) => ({ sentence, age: readingAge(sentence) ?? 0 })).sort((a, b) => b.age - a.age)[0];
    faults.push(`It reads at age ${(Math.ceil(age * 10) / 10).toFixed(1)}. Its hardest sentence is "${hardest.sentence}". Split it or use plainer words, for age ${ARTICLE_SUMMARY_READING_AGE}.`);
  }
  return { summary, age, faults, soft: old && faults.length === 1 && age <= MOST_READING_AGE };
}

/** What the writer is sent: the article, and when it is asked again, its last summary and the rules that summary broke. */
export function articleSummaryPrompt(article: SummaryArticle, last?: Pick<SummaryCheck, "summary" | "faults"> | null): string {
  const asked = JSON.stringify({ title: article.title, publication: article.publication, words: article.words });
  if (!last) return asked;
  return [
    asked,
    `Your last summary broke these rules:\n${last.faults.map((fault) => `- ${fault}`).join("\n")}`,
    "Write it again so it keeps every rule. Say the same things about the article.",
    ...(last.summary ? [JSON.stringify({ summary: last.summary })] : []),
  ].join("\n\n");
}

/** One ask of the writer's model: the prompt, and whether it is a send-back. Its reply's words. */
export type AskSummaryWriter = (prompt: string, again: boolean) => Promise<string>;

/**
 * The summary, written and checked: the first that keeps every rule, sent back with what it broke up to
 * `ARTICLE_SUMMARY_ASKS` asks in all. After the last ask the one closest to 12 is kept when its only fault is an age of
 * 14 or under, as the SEO Report's summary and the eye's meaning already are; otherwise nothing is.
 */
export async function writeArticleSummary(ask: AskSummaryWriter, article: SummaryArticle): Promise<{ status: "written"; summary: string } | { status: "failed" }> {
  const tries: SummaryCheck[] = [];
  // Typed by `as`: declared as null, the loop's own narrowing would read it as never.
  let last = null as Pick<SummaryCheck, "summary" | "faults"> | null;
  for (let at = 0; at < ARTICLE_SUMMARY_ASKS; at += 1) {
    const reply = parseTranslation(await ask(articleSummaryPrompt(article, last), at > 0), ["summary"]);
    if (!reply) {
      last = { summary: last?.summary ?? "", faults: [...(last?.faults ?? []), 'Your last answer was not a JSON object with the one string key "summary".'] };
      continue;
    }
    const checked = checkArticleSummary(reply.summary);
    if (checked.faults.length === 0) return { status: "written", summary: checked.summary };
    tries.push(checked);
    last = checked;
  }
  const closest = tries.filter((tried) => tried.soft).sort((a, b) => (a.age ?? 0) - (b.age ?? 0))[0];
  return closest ? { status: "written", summary: closest.summary } : { status: "failed" };
}
