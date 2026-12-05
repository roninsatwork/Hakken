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

/**
 * Where a website's Share of voice lives: since 25 November 2026 inside Businesses, which took it in with Visibility's
 * Businesses recommended (generative-search-four-pages-plan-2026-11-25.md, F1). Every link to Share of voice lands there.
 */
export function generativeSharePath(siteId: string): string {
  return generativeBusinessesPath(siteId);
}

/** Businesses: every business the assistants name or show as a card (generative-search-four-pages-plan-2026-11-25.md, F1). */
export function generativeBusinessesPath(siteId: string): string {
  return `/app/generative-search/${siteId}/businesses`;
}

/**
 * Your pages: the website's pages AI assistants link to or read (generative-search-four-pages-plan-2026-11-25.md, F3). It
 * took in Visibility's Sources cited and Read but not cited.
 */
export function generativeYourPagesPath(siteId: string): string {
  return `/app/generative-search/${siteId}/your-pages`;
}

/** One of your pages, opened from a row on Your pages (F4), by its path: "/door-handles.html". */
export function generativeYourPagePath(siteId: string, page: string): string {
  return `/app/generative-search/${siteId}/your-pages/page?page=${encodeURIComponent(page)}`;
}

/** One business's own page, opened from a row on Businesses (F2): by its website, or its name where it has none. */
export function generativeBusinessPath(siteId: string, business: string): string {
  return `/app/generative-search/${siteId}/businesses/business?business=${encodeURIComponent(business)}`;
}

/** Where a website's Fan-out queries live since they moved into Generative Search (generative-search-fan-out-plan-2026-11-24.md, F1). */
export function generativeFanOutPath(siteId: string): string {
  return `/app/generative-search/${siteId}/fan-out`;
}

/** Add a search, a page of its own from Fan-out queries (clients-make-their-own-changes-plan-2026-12-05.md). */
export function generativeFanOutAddPath(siteId: string): string {
  return `/app/generative-search/${siteId}/fan-out/add`;
}

/** Change one search under one question, a page of its own from the search's pencil. */
export function generativeFanOutChangePath(siteId: string, question: string, search: string): string {
  return `/app/generative-search/${siteId}/fan-out/change?question=${encodeURIComponent(question)}&search=${encodeURIComponent(search)}`;
}

/** Tracked questions' two pages with fields: add a question and change one. */
export function generativeTrackedAddPath(siteId: string): string {
  return `/app/generative-search/${siteId}/tracked/add`;
}

export function generativeTrackedChangePath(siteId: string, question: string): string {
  return `/app/generative-search/${siteId}/tracked/change?question=${encodeURIComponent(question)}`;
}

/**
 * Ask AI assistants: ask your own question and see each answer as it comes in (generative-search-ask-plan-2026-11-25.md,
 * A2). With a question, it opens with it typed in, as a buyer question's Ask this question opens it
 * (generative-search-buyer-questions-plan-2026-12-04.md, B3).
 */
export function generativeAskPath(siteId: string, question?: string): string {
  return `/app/generative-search/${siteId}/ask${question ? `?question=${encodeURIComponent(question)}` : ""}`;
}

/** Buyer questions: the questions a website's buyers would ask an AI assistant, asked at every check (B3). */
export function generativeBuyerQuestionsPath(siteId: string): string {
  return `/app/generative-search/${siteId}/buyer-questions`;
}

/** One buyer question's own page, opened from a row on Buyer questions, by its words (B3). */
export function generativeBuyerQuestionPath(siteId: string, prompt: string): string {
  return `/app/generative-search/${siteId}/buyer-questions/question?question=${encodeURIComponent(prompt)}`;
}

/** A question you asked, opened straight after Ask and from Ask AI assistants' table (A2). */
export function generativeAskedPath(siteId: string, askId: string): string {
  return `/app/generative-search/${siteId}/ask/question?ask=${encodeURIComponent(askId)}`;
}

/** Tracked questions: every question asked at each check, and Stop tracking (A3). */
export function generativeTrackedPath(siteId: string): string {
  return `/app/generative-search/${siteId}/tracked`;
}

/**
 * Brand radar's pages, moved here from Visibility on 26 November 2026 (brand-radar-generative-search-plan-2026-11-26.md):
 * the Overview, Websites AI cites and AI Overview gaps, and the four pages they open. Visibility's old addresses forward
 * here.
 */
export function brandRadarPath(siteId: string): string {
  return `/app/generative-search/${siteId}/brand-radar`;
}

export function brandRadarWebsitesPath(siteId: string): string {
  return `/app/generative-search/${siteId}/brand-radar/websites`;
}

export function brandRadarGapsPath(siteId: string): string {
  return `/app/generative-search/${siteId}/brand-radar/gaps`;
}

/** A question's own page: who Google's AI Overview named for it and the pages it cited. */
export function brandRadarQuestionPath(siteId: string, question: string): string {
  return `/app/generative-search/${siteId}/brand-radar/question?question=${encodeURIComponent(question)}`;
}

/** A website AI cites, by its address: "healthcareers.nhs.uk". */
export function brandRadarWebsitePath(siteId: string, website: string): string {
  return `/app/generative-search/${siteId}/brand-radar/website?website=${encodeURIComponent(website)}`;
}

/** A page AI cites, by its full address. */
export function brandRadarPagePath(siteId: string, url: string): string {
  return `/app/generative-search/${siteId}/brand-radar/page?url=${encodeURIComponent(url)}`;
}

/** One of your tracked searches: Google's results at its newest check, and who the AI Overview cites. */
export function brandRadarSearchPath(siteId: string, keyword: string): string {
  return `/app/generative-search/${siteId}/brand-radar/search?keyword=${encodeURIComponent(keyword)}`;
}
