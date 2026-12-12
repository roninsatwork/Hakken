/**
 * What a page should have, as yes or no checks (topical-authority-points-plan-2026-12-09.md, "Can Jev see what a page already
 * has?"), and the one Jev is asked of a page and a search (`OFFERS_CHECK`). The Topical Authority specialist wrote the checks
 * from the wiki, and Jev answered them on pages the monthly build read for its What to do, until What to do stopped being
 * written in advance (advice-in-ask-hakken-2026-12-12.md). What the specialist was told is still shown on its Instructions page
 * (`TOPICAL_FIXED`). Free of Convex functions.
 */

/** One check. A yes is good. `say` is what to do where it's a no, and goes into a step as it stands. */
export type PageCheck = { key: string; asks: string; counts: string; say: string };

/** The two checks tried on 103 pages of seven websites on 10 December 2026, with no page wrongly said to lack one. */
export const TRIED_CHECKS: readonly PageCheck[] = [
  {
    key: "client-words",
    asks: "Does `text` contain any words from a client of `business` about working with `business`?",
    counts: "It's often a short passage with no quotation marks and no heading: someone outside the business says what the team did for them or what it was like (\"They fixed our heating the same day\", \"I would use this firm again\"), and then that person's name. Words the business says about itself or its own work don't count, and neither do a list of clients' names or logos.",
    say: "Add a few words from a client about working with you.",
  },
  {
    key: "work-shown",
    asks: "Does `text` describe any piece of work `business` did for one particular client?",
    counts: "A case study or a project: it says what was made for that client, or what changed for them. The client may be named, or only described (\"a family bakery\"). General talk of what the business does for its clients doesn't count, and neither do a list of clients' names or logos, or work by another company.",
    say: "Show a piece of work you did for a client and what changed for them.",
  },
];

/** Who the checks are for: a shop's page shows a range of products and an agency's sells its work, so each has its own list. */
export type CheckedKind = "SHOP" | "SERVICE";

/** The checks every list starts with. A shop has no work for one client to show, so its list is all the specialist's. */
export const triedFor = (kind: CheckedKind): readonly PageCheck[] => (kind === "SHOP" ? [] : TRIED_CHECKS);

export const pageChecksFormat = (kind: CheckedKind): string => [
  `You aren't writing about one website. From the method you've just read, write the yes or no checks you'd make on one page ${kind === "SHOP" ? "of an online shop that sells a range of products, such as brass door handles" : "that sells a service, such as boiler repairs"}, to see what it's missing. Later, a careful reader answers each check on the business's page and on a tracked website's page that does better. Where theirs is a yes and the business's is a plain no, your advice is shown to the business owner as you wrote it.`,
  "The reader is given the page's whole words and nothing else. They can't see pictures, layout, links, the menu, other pages, speed or Google. So every check must be one the page's own words settle.",
  "Each check asks whether one plain thing is there. Two careful people reading the page would give the same answer. Never ask whether something is good, clear, strong or enough.",
  ...(triedFor(kind).length ? [`These are checked already, so leave them out: ${triedFor(kind).map((each) => each.asks).join(" ")}`] : []),
  "Also leave out whether the page talks about the searches it should win, which is checked for each search.",
  "Reply with only JSON: {\"checks\": [ ... ]}, 8 to 10 of them, the most useful first. Each:",
  "{\"key\": two to four small words joined by dashes, such as \"says-the-price\",",
  " \"asks\": one question, starting \"Does `text`\", about one thing. A yes is good. Call the business `business`,",
  " \"counts\": one to three sentences saying what counts as a yes, however it's worded, and what looks like it but doesn't count,",
  " \"say\": one short sentence to the owner, of 16 words at most, starting with what to do}",
  "Write \"say\" for a reading age of 12: short everyday words, no SEO terms, no numbers, no names, no promise of a result, no dashes, no colons and no comma before the last \"and\" of a list. It must be true and useful for any business whose page lacks the thing.",
].join("\n");

/** What is always added to the specialist's brief, shown read-only on its Instructions page. */
export const TOPICAL_FIXED = [
  "It writes the checks made on a page, once for shops and once for businesses that sell their work, and again when the Reading room articles ticked \"Teaches the agents\" change. It reads the global wiki's short pages on topical authority, learnt from those articles, as other people's words to learn the method from, never to copy. Its log names the pages it read, or says the wiki has none yet.",
  pageChecksFormat("SERVICE"),
].join("\n\n");

/** Whether a page says the business offers what a search is for, as Jev is asked it (tried on 49 searches, 10 December 2026). */
export const OFFERS_CHECK = {
  key: "offers",
  asks: "Does `text` say that `business` offers what a person typing `search` into Google is looking for?",
  counts: "It counts however it's worded: \"we design brands\" answers \"brand designers\". A wider service that plainly takes it in counts. A place in the search counts only if the page names that place or a wider one around it. It doesn't count where the page never speaks of that service, or only names it in passing as a link to another page.",
} as const;
