/**
 * Where a website's Mentions lives since it moved into Generative Search
 * (docs/plans/active/generative-search-mentions-plan-2026-11-24.md, G5). Every link to it, on a screen, in Ask Hakken
 * or in a task, is built here, so none can point at Visibility's old address again. That address still forwards here.
 */
export function generativeMentionsPath(siteId: string): string {
  return `/app/generative-search/${siteId}/mentions`;
}
