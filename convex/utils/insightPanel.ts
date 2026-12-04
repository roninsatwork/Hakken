import { v } from "convex/values";

/**
 * The buyer-question panel (docs/plans/active/insights-analyst-plan.md I28,
 * phase 12, drawn as the VisAiAnswers board): the questions a business's
 * buyers would ask an AI assistant, built from what they search for, the
 * services the business sells and the guides that bring it visitors, phrased
 * with and without its name — asked of every assistant each week, once the
 * company's "Buyer questions" collection is switched on. The answers land in
 * the AI answer tables Visibility already keeps.
 */

export const panelQuestionValidator = v.object({
  prompt: v.string(),
  /** What it was built from: a search buyers make, "your name", or a guide's subject. */
  builtFrom: v.string(),
  kind: v.union(v.literal("SEARCH"), v.literal("NAME"), v.literal("GUIDE")),
  /** Searches a month for what it was built from, where Google's results say. */
  volume: v.union(v.number(), v.null()),
  withName: v.boolean(),
});

/** Questions in a panel. */
export const PANEL_SIZE = 40;

/** How the panel's questions are written. */
export const PANEL_RULES = [
  `You build a panel of ${PANEL_SIZE} questions a business's buyers would ask an AI assistant such as ChatGPT when choosing a supplier, so the business can see whether the assistant names it.`,
  "Write each as a real person would type it: plain, specific, with the place where the business works when buyers would say it. Most name no business; about one in eight names the business itself (\"Is [name] a good …?\", \"What does [name] charge for …?\").",
  "Build them from the searches given, most searched first, so each service the business sells is covered; add two or three from the guides that bring it visitors. Never invent a service it doesn't offer.",
  "Answer only with JSON: {\"questions\": [{\"prompt\": the question, \"builtFrom\": the search or guide subject it came from, exactly as given, or \"your name\", \"kind\": \"SEARCH\", \"NAME\" or \"GUIDE\"}]}.",
].join("\n");
