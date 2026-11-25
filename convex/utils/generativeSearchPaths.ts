/**
 * Where a website's Mentions lives since it moved into Generative Search
 * (docs/plans/active/generative-search-mentions-plan-2026-11-24.md, G5). Every link to it, on a screen, in Ask Hakken
 * or in a task, is built here, so none can point at Visibility's old address again. That address still forwards here.
 */
export function generativeMentionsPath(siteId: string): string {
  return `/app/generative-search/${siteId}/mentions`;
}

/** A question's own page, opened from a question in Mentions (generative-search-question-plan-2026-11-25.md, Q1). */
export function generativeQuestionPath(siteId: string, prompt: string): string {
  return `/app/generative-search/${siteId}/mentions/question?question=${encodeURIComponent(prompt)}`;
}

/** Where a website's Share of voice lives since it moved into Generative Search (generative-search-share-of-voice-plan-2026-11-24.md, S1). */
export function generativeSharePath(siteId: string): string {
  return `/app/generative-search/${siteId}/share-of-voice`;
}

/** Where a website's Fan-out queries live since they moved into Generative Search (generative-search-fan-out-plan-2026-11-24.md, F1). */
export function generativeFanOutPath(siteId: string): string {
  return `/app/generative-search/${siteId}/fan-out`;
}
