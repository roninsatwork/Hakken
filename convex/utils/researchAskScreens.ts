/**
 * Keyword research's pages as Ask Hakken's tool names them (keyword-research-ask-hakken-plan-2026-12-03.md): here,
 * apart from the read, so the tool's handler names them without reaching a module that defines functions.
 *
 * - `lookUp`: Look up, the cost of a new keyword and the last few lookups.
 * - `pastLookups`: every keyword looked up.
 * - `keyword`: one keyword's own pages: Overview, Google's results, the three kinds of idea and What the AI says.
 * - `competitors`: a website's competitors and their content gaps.
 * - `competitor`: one competitor's content gap.
 * - `lists`: every research list.
 * - `list`: one research list's keywords.
 */
export const RESEARCH_SCREENS = ["lookUp", "pastLookups", "keyword", "competitors", "competitor", "lists", "list"] as const;
export type ResearchScreen = (typeof RESEARCH_SCREENS)[number];
