import { FEWEST_WORDS, MOST_READING_AGE, readingAge, writingFaults } from "../writingRules";

/**
 * What a Reading room story means for one website, written by the eye when it's pressed on the story's page, and never before
 * (advice-in-ask-hakken-2026-12-12.md, question 5; Anthony, 12 December 2026: "News in the eye"). Until then the News
 * Collector and Helpful content's writer wrote one "What it means for you" for each story, the same for every client. Now the
 * Head of Strategy writes it for the company's own website, from the story's words and what the business does. This file holds
 * what the writer is told and the checks on what it writes. No database here.
 */

/** Paragraphs a meaning may have, and the most each may hold. */
export const MEANING_MOST_PARAGRAPHS = 3;
export const MEANING_MOST_CHARS = 420;
/** Hakken's reading age (AGENTS.md): each paragraph is sent back over it. After the one send-back, up to 14 is kept. */
export const MEANING_READING_AGE = 12;
/** How long the writer may take, and the most it may write. */
export const MEANING_ASK_MS = 2 * 60 * 1000;
export const MEANING_TOKENS = 2_000;
/** What the writer is handed at most: the story's summary, what was written about it before, and what the business does. */
export const MEANING_SUMMARY_CHARS = 1_500;
export const MEANING_BACKGROUND_CHARS = 600;
export const MEANING_BUSINESS_CHARS = 600;

/** A story as the writer reads it: what it is, where it's from, its words, and a Google update's rollout. */
export type MeaningStory = {
  /** "a Google update", "a YouTube video", "an article"… */
  kind: string;
  title: string;
  from: string;
  /** The day it was published or added, "YYYY-MM-DD". */
  published: string;
  summary: string;
  /** "What it means for you" as an admin or the old writer wrote it, the same for everyone: background only. */
  background: string;
  /** A Google update's rollout in words; empty for any other story. */
  rollout: string;
};

export type MeaningWebsite = { host: string; sector: string | null; description: string | null };

/** The writer's job, as the Head of Strategy is told it. */
export const MEANING_TASK = [
  "You write for the owner of one website, on the page of a story about Google, SEO or AI search.",
  "Say what the story means for this website: what changes for it, what to watch and what to do, if anything.",
  "Use only what the story says and what you're told about the business. Never make up a figure, a date or a fact the story doesn't give.",
  "The background was written for everyone. Use it only where it fits this business.",
  "If the story changes nothing for a business like this one, say so plainly in one paragraph.",
  `Answer in JSON only: {"paragraphs": ["…"]}. Write 1 to ${MEANING_MOST_PARAGRAPHS} short paragraphs of one to three short sentences, each at most ${MEANING_MOST_CHARS} characters.`,
  `Write at a reading age of ${MEANING_READING_AGE}, in everyday words. Speak to the owner as "you" and "your website".`,
  "No dashes or colons joining two ideas, no em dashes, and no comma before the \"and\" that ends a list. Never name the software you write for.",
].join("\n");

/** A Google update's rollout as the writer reads it. */
export function rolloutWords(update: { startedOn: string; finishedOn?: string; expectedDays?: number; comingIn?: string }): string {
  if (update.comingIn !== undefined) return update.comingIn ? `Announced, starting in ${update.comingIn}. It hasn't started yet.` : "Announced. It hasn't started yet.";
  if (update.finishedOn) return `It started on ${update.startedOn} and finished on ${update.finishedOn}.`;
  return `It started on ${update.startedOn} and is still rolling out.${update.expectedDays ? ` Google said it may take up to ${update.expectedDays} days.` : ""}`;
}

const cut = (text: string, most: number) => (text.length > most ? `${text.slice(0, most)}…` : text);

/** What the writer is asked, with its last answer and what broke the rules when it's sent back. */
export function meaningPrompt(story: MeaningStory, website: MeaningWebsite, last?: { paragraphs: readonly string[]; faults: readonly string[] }): string {
  const asked = JSON.stringify({
    website: website.host,
    business: cut([website.sector, website.description].filter(Boolean).join(". "), MEANING_BUSINESS_CHARS) || "Not known. Write for a business that runs this website.",
    story: {
      what: story.kind,
      title: story.title,
      from: story.from,
      published: story.published,
      says: cut(story.summary, MEANING_SUMMARY_CHARS),
      ...(story.rollout ? { rollout: story.rollout } : {}),
      ...(story.background ? { background: cut(story.background, MEANING_BACKGROUND_CHARS) } : {}),
    },
  });
  if (!last) return asked;
  return [
    asked,
    `Your last answer is below. It broke these rules:\n${last.faults.join("\n")}`,
    "Mend only the paragraphs at fault. Keep every other paragraph word for word.",
    JSON.stringify({ paragraphs: last.paragraphs }),
  ].join("\n\n");
}

/** What the writer wrote, checked: every paragraph it gave, the ones fit to show, and every rule broken, in words it can be sent back. */
export type CheckedMeaning = { paragraphs: string[]; kept: string[]; faults: string[] };

/** The writer's answer held to the rules: its length, the writing guide's checks and the reading age. */
export function checkMeaning(answer: unknown): CheckedMeaning {
  const list = answer && typeof answer === "object" ? (answer as { paragraphs?: unknown }).paragraphs : null;
  const given = Array.isArray(list) ? list.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean) : [];
  if (given.length === 0) return { paragraphs: [], kept: [], faults: ["The answer had no paragraphs."] };
  const faults: string[] = [];
  if (given.length > MEANING_MOST_PARAGRAPHS) faults.push(`There are ${given.length} paragraphs. Write at most ${MEANING_MOST_PARAGRAPHS}.`);
  const paragraphs = given.slice(0, MEANING_MOST_PARAGRAPHS);
  const kept: string[] = [];
  paragraphs.forEach((text, at) => {
    const where = `Paragraph ${at + 1}`;
    const hard: string[] = [];
    if (text.length > MEANING_MOST_CHARS) hard.push(`is too long. Keep it under ${MEANING_MOST_CHARS} characters.`);
    if (/\bHakken\b/i.test(text)) hard.push("names the software. Say what the story means for the website.");
    for (const fault of writingFaults(text)) if (fault.rule !== "reading-age" && fault.rule !== "hakken") hard.push(`breaks a rule. ${fault.fix}`);
    const words = text.match(/[A-Za-z0-9'’]+/g)?.length ?? 0;
    const age = words >= FEWEST_WORDS ? readingAge(text) : null;
    const old = age !== null && age > MEANING_READING_AGE;
    if (old) hard.push(`reads at age ${(Math.ceil(age * 10) / 10).toFixed(1)}. Use shorter words and sentences, for age ${MEANING_READING_AGE}.`);
    faults.push(...hard.map((fault) => `${where} ${fault}`));
    // A paragraph a little over 12, and fine otherwise, is kept: the checks' own line is 14.
    const soft = old && hard.length === 1 && age <= MOST_READING_AGE;
    if (hard.length === 0 || soft) kept.push(text);
  });
  return { paragraphs, kept, faults };
}

/** The story's words a meaning is written from, as a short fingerprint (FNV-1a): once they change, it's written again. */
export function meaningWrittenFor(story: MeaningStory): string {
  const text = JSON.stringify([story.title, story.summary, story.background, story.rollout]);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}
