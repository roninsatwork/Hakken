import { isNumber, isRow, named, partWithFacts, rowsOf, withRowNames, type OwnFound, type Row } from "./shared";
import { vsBeside } from "./visibilityMarket";
import { VISIBILITY_OWN } from "./visibility";

/**
 * Generative Search's own findings (generative-search-four-pages-plan-2026-11-25.md, F7; Anthony, 25 November 2026: "are
 * all the pages in the new generative search section wired into what hakken sees and working correctly", then "Yes, do
 * it"). Each page's rules read the figures it hands its eye (`eyeData/generativeSearch.ts`) and pick its biggest things.
 * Mentions, Share of voice and a question's page keep Visibility's AI rules (`own/visibilityMarket.ts`); Businesses, a
 * question you asked and Tracked questions start from them and add their own. The figures come from each question's
 * newest answers, so most of these pages read the same whatever the dates. No database here.
 */

/** A whole too small to say a share of. */
const LEAST_WHOLE = 3;
const shareOfVoice = VISIBILITY_OWN["generativeSearch.share"].find;
const mentions = VISIBILITY_OWN["generativeSearch.mentions"].find;
const part = (data: Row, name: string): Row | null => (isRow(data[name]) ? (data[name] as Row) : null);
const count = (value: unknown): number => (isNumber(value) ? value : 0);
const text = (value: unknown, fallback: string): string => (typeof value === "string" && value.trim() ? value.trim() : fallback);

/** Businesses: the share of voice, then the cards, yours against the business shown most. */
function businessesFindings(data: Row): OwnFound[] {
  const found = shareOfVoice(data);
  const cards = part(data, "cards");
  if (!cards || count(cards.answers) < LEAST_WHOLE) return found;
  const rows = rowsOf(cards.businesses).filter((row) => named(row) && isNumber(row.cardShowings));
  const you = rows.find((row) => row.you === 1);
  const leader = rows.filter((row) => row.you !== 1).sort((left, right) => count(right.cardShowings) - count(left.cardShowings))[0];
  if (leader && count(leader.cardShowings) > 0) {
    // Your name as Share of voice has it, where no answer showed your card.
    const voiceYou = rowsOf(part(data, "voice")?.engines).flatMap((engine) => rowsOf(engine.websites)).find((row) => row.you === 1);
    const yourName = you ? named(you)! : (voiceYou && named(voiceYou)) || "You";
    found.push(vsBeside("cards", yourName, "cardShowings", count(you?.cardShowings), count(leader.cardShowings), named(leader)!, you && count(you.cardShowings) >= count(leader.cardShowings) ? 0.8 : 1.15));
    found.push(partWithFacts("cardsLeader", named(leader)!, "cardAnswers", count(leader.cardShowings), count(cards.answers), 0.7, { of: "the AI answers that showed cards" }));
  }
  return found;
}

/** A business: how often the newest answers named it, how often without you, and its cards beside yours. */
function businessFindings(data: Row): OwnFound[] {
  const business = part(data, "business");
  if (!business) return [];
  const name = text(business.name, "This business");
  const answers = count(business.answers);
  const found: OwnFound[] = [];
  if (answers >= LEAST_WHOLE) {
    found.push(partWithFacts("named", name, "newestAnswers", count(business.named), answers, 1.2, { of: "the newest answers" }));
    if (business.isYou !== 1 && count(business.named) > 0) {
      found.push(partWithFacts("without", `${name}, named without you`, "named", count(business.namedWithoutYou), count(business.named), 1.3, { of: `the answers naming ${name}` }));
    }
  }
  if (business.isYou !== 1 && isNumber(business.cardShowings) && isNumber(business.youCardShowings) && count(business.cardAnswers) >= LEAST_WHOLE) {
    found.push(vsBeside("cards", name, "cardShowings", count(business.cardShowings), count(business.youCardShowings), text(business.you, "you"), 0.9));
  }
  return found;
}

/** Your pages: who got the links at the newest check, the page linked most, and the page ChatGPT read most without linking. */
function yourPagesFindings(data: Row): OwnFound[] {
  const found: OwnFound[] = [];
  const links = rowsOf(data.whoGotLinks).filter((row) => named(row) && isNumber(row.aiLinks));
  const all = links.reduce((sum, row) => sum + count(row.aiLinks), 0);
  const you = links.find((row) => row.you === 1);
  if (you && all >= LEAST_WHOLE * 2) {
    const share = (row: Row) => (100 * count(row.aiLinks)) / all;
    const rivals = links.find((row) => row.rivals === 1);
    const others = links.find((row) => row.you !== 1 && row.rivals !== 1);
    if (rivals) found.push(vsBeside("rivals", named(you)!, "linkSharePercent", share(you), share(rivals), named(rivals)!, 1.3));
    if (others && count(others.aiLinks) > count(you.aiLinks)) found.push(vsBeside("others", named(you)!, "linkSharePercent", share(you), share(others), named(others)!, 1.1));
  }
  const pages = rowsOf(data.pages).filter((row) => named(row));
  const linked = pages.reduce((sum, row) => sum + count(row.aiLinks), 0);
  const top = [...pages].sort((left, right) => count(right.aiLinks) - count(left.aiLinks))[0];
  if (top && linked >= LEAST_WHOLE && count(top.aiLinks) > 0) found.push(partWithFacts("pages", named(top)!, "aiLinks", count(top.aiLinks), linked, 1.2, { of: "the links to your pages" }));
  const read = pages.filter((row) => isNumber(row.readNoLink));
  const unread = read.reduce((sum, row) => sum + count(row.readNoLink), 0);
  const most = [...read].sort((left, right) => count(right.readNoLink) - count(left.readNoLink))[0];
  if (most && unread >= LEAST_WHOLE && count(most.readNoLink) > 0) found.push(partWithFacts("read", named(most)!, "readNoLink", count(most.readNoLink), unread, 1.0, { of: "ChatGPT's reads of your pages that ended without a link" }));
  return found;
}

/** One of your pages: the assistant linking to it most, ChatGPT's reads without a link, and the page linked in its place most. */
function yourPageFindings(data: Row): OwnFound[] {
  const page = part(data, "page");
  if (!page) return [];
  const name = text(page.name, "This page");
  const found: OwnFound[] = [];
  const engines = rowsOf(page.engines).filter((row) => named(row));
  const links = count(page.aiLinks);
  const top = [...engines].sort((left, right) => count(right.aiLinks) - count(left.aiLinks))[0];
  if (top && links >= LEAST_WHOLE && count(top.aiLinks) > 0) found.push(partWithFacts("engines", `${name} · ${named(top)}`, "aiLinks", count(top.aiLinks), links, 1.1, { of: `the links to ${name}` }));
  const names = isRow(data.names) ? (data.names as Row) : {};
  if (isNumber(page.read) && count(page.read) >= LEAST_WHOLE) found.push(partWithFacts("read", text(names.readWithoutLink, "Read, not linked"), "pageReads", count(page.readNoLink), count(page.read), 1.2, { of: "the times ChatGPT read it" }));
  const instead = rowsOf(data.instead).filter((row) => named(row));
  const all = instead.reduce((sum, row) => sum + count(row.linkedInstead), 0);
  const first = [...instead].sort((left, right) => count(right.linkedInstead) - count(left.linkedInstead))[0];
  if (first && all >= LEAST_WHOLE) found.push(partWithFacts("instead", named(first)!, "linkedInstead", count(first.linkedInstead), all, 1.0, { of: "the links given in place of this page" }));
  return found;
}

/**
 * A question you asked: the answers so far that named you, those naming only your rivals, and you against the rival named
 * most; with enough answers, the share of voice too.
 */
function askedFindings(data: Row): OwnFound[] {
  const found = shareOfVoice(data);
  const asked = part(data, "asked");
  if (!asked || count(asked.answers) < 2) return found;
  const names = isRow(asked.names) ? (asked.names as Row) : {};
  const you = text(asked.you, "You");
  found.push(partWithFacts("you", text(names.namedYou, "Named you"), "answersSoFar", count(asked.namedYou), count(asked.answers), 1.3, { of: "the answers so far" }));
  if (count(asked.rivalsOnly) > 0) found.push(partWithFacts("rivalsOnly", text(names.rivalsOnly, "Named only your tracked websites"), "answersSoFar", count(asked.rivalsOnly), count(asked.answers), 1.2, { of: "the answers so far" }));
  if (typeof asked.rival === "string") found.push(vsBeside("rival", you, "named", count(asked.namedYou), count(asked.rivalNamed), asked.rival, 1.0));
  return found;
}

/** Tracked questions: Mentions' findings, then the tracked questions no assistant names you on. */
function trackedFindings(data: Row): OwnFound[] {
  const found = mentions(data);
  const tracked = part(data, "tracked");
  const names = tracked && isRow(tracked.names) ? (tracked.names as Row) : {};
  if (tracked && count(tracked.answered) >= LEAST_WHOLE && count(tracked.neverNamed) > 0) {
    found.push(partWithFacts("never", text(names.never, "Questions no assistant names you on"), "questions", count(tracked.neverNamed), count(tracked.answered), 1.4, { of: "the questions you track with answers" }));
  }
  return found;
}

/** Ask AI assistants: the questions asked that no assistant named you on, and those naming you that aren't tracked. */
function askFindings(data: Row): OwnFound[] {
  const asked = part(data, "asked");
  if (!asked || count(asked.answered) < LEAST_WHOLE) return [];
  const names = isRow(asked.names) ? (asked.names as Row) : {};
  const found: OwnFound[] = [];
  if (count(asked.notNamed) > 0) found.push(partWithFacts("notNamed", text(names.notNamed, "Questions no assistant named you on"), "questions", count(asked.notNamed), count(asked.answered), 1.3, { of: "the questions you asked with answers" }));
  if (count(asked.namedNotTracked) > 0) found.push(partWithFacts("notTracked", text(names.notTracked, "Questions you don't track where an assistant named you"), "questions", count(asked.namedNotTracked), count(asked.answered), 0.9, { of: "the questions you asked with answers" }));
  return found;
}

/**
 * Fan-out queries: of the searches the assistants ran that were checked on Google, those where you aren't in the top 100,
 * and those where you're in the top 10. The page's own answer (`siteAngles.listAngles`), with its names handed in.
 */
function fanOutFindings(data: Row): OwnFound[] {
  const names = isRow(data.names) ? (data.names as Row) : {};
  const checked = rowsOf(data.rows).filter((row) => isRow(row.position));
  if (checked.length < LEAST_WHOLE) return [];
  const placeOf = (row: Row) => (row.position as Row).value;
  const missing = checked.filter((row) => !isNumber(placeOf(row))).length;
  const top10 = checked.filter((row) => isNumber(placeOf(row)) && (placeOf(row) as number) <= 10).length;
  const found: OwnFound[] = [];
  if (missing > 0) found.push(partWithFacts("notRanked", text(names.notRanked, "Searches where you're not in Google's top 100"), "searches", missing, checked.length, 1.3, { of: "the searches checked on Google" }));
  if (top10 > 0) found.push(partWithFacts("top10", text(names.top10, "Searches where you're in Google's top 10"), "searches", top10, checked.length, 1.0, { of: "the searches checked on Google" }));
  return found;
}

/**
 * Buyer questions (generative-search-buyer-questions-plan-2026-12-04.md, B5): the buyer questions an assistant named you on,
 * of those with answers; the assistants naming you most and least; the question searched most that no assistant named you
 * on; and the same share for each kind of question, from your searches, with your name or from your guides.
 */
function buyerQuestionsFindings(data: Row): OwnFound[] {
  const buyer = part(data, "buyer");
  if (!buyer || count(buyer.answered) < LEAST_WHOLE) return [];
  const names = isRow(buyer.names) ? (buyer.names as Row) : {};
  const found: OwnFound[] = [
    partWithFacts("named", text(names.named, "Questions where an assistant named you"), "questions", count(buyer.namedYou), count(buyer.answered), 1.4, { of: "the buyer questions with answers" }),
  ];
  const share = (row: Row) => count(row.namedYou) / count(row.answered);
  const assistants = rowsOf(data.assistants).filter((row) => named(row) && count(row.answered) >= LEAST_WHOLE).sort((left, right) => share(right) - share(left));
  const most = assistants[0];
  const least = assistants.at(-1);
  if (most && least && most !== least && share(most) > share(least)) {
    found.push(partWithFacts("assistantMost", named(most)!, "questions", count(most.namedYou), count(most.answered), 1.1, { of: `the buyer questions ${named(most)} answered` }));
    found.push(partWithFacts("assistantLeast", named(least)!, "questions", count(least.namedYou), count(least.answered), 1.2, { of: `the buyer questions ${named(least)} answered` }));
  }
  const unnamed = rowsOf(data.questions).filter((row) => named(row) && count(row.answered) > 0 && count(row.namedYou) === 0 && count(row.searchVolume) > 0);
  const searched = unnamed.reduce((sum, row) => sum + count(row.searchVolume), 0);
  const top = [...unnamed].sort((left, right) => count(right.searchVolume) - count(left.searchVolume))[0];
  if (top) found.push(partWithFacts("unnamed", named(top)!, "searchVolume", count(top.searchVolume), searched, 1.0, { of: "the monthly searches behind the buyer questions no assistant named you on" }));
  for (const kind of rowsOf(data.kinds).filter((row) => named(row) && count(row.answered) >= LEAST_WHOLE)) {
    found.push(partWithFacts("kind", named(kind)!, "questions", count(kind.namedYou), count(kind.answered), 0.9, { of: "those buyer questions with answers" }));
  }
  return found;
}

/** A buyer question: the newest answers that named you, and those that answered without naming you, by assistant. */
function buyerQuestionFindings(data: Row): OwnFound[] {
  const question = part(data, "question");
  if (!question || count(question.answered) < 2) return [];
  const names = isRow(question.names) ? (question.names as Row) : {};
  const answered = count(question.answered);
  const found: OwnFound[] = [
    partWithFacts("namedYou", text(names.namedYou, "Named you"), "aiAnswers", count(question.namedYou), answered, 1.3, { of: "its newest answers" }),
  ];
  const without = rowsOf(data.assistants).filter((row) => named(row) && row.namedYou !== 1);
  if (without.length > 0) {
    found.push(withRowNames(
      partWithFacts("notNamed", text(names.notNamed, "Answered without naming you"), "aiAnswers", without.length, answered, 1.2, { of: "its newest answers" }),
      without.map((row) => named(row)!),
    ));
  }
  return found;
}

export const GENERATIVE_SEARCH_OWN: Readonly<Record<string, { general: boolean; find: (data: Row) => OwnFound[] }>> = {
  "generativeSearch.businesses": { general: false, find: businessesFindings },
  "generativeSearch.business": { general: false, find: businessFindings },
  "generativeSearch.yourPages": { general: false, find: yourPagesFindings },
  "generativeSearch.yourPage": { general: false, find: yourPageFindings },
  // A question you asked hands its eye a question page's figures, so it is read by the same rules.
  "generativeSearch.asked": { general: false, find: askedFindings },
  "generativeSearch.tracked": { general: false, find: trackedFindings },
  "generativeSearch.ask": { general: false, find: askFindings },
  "generativeSearch.fanOut": { general: false, find: fanOutFindings },
  "generativeSearch.buyerQuestions": { general: false, find: buyerQuestionsFindings },
  "generativeSearch.buyerQuestion": { general: false, find: buyerQuestionFindings },
};
