/**
 * An event's own name in words, for an event with no everyday name and none Hakken knows: "Brochure request" for
 * `brochure_request`. Kept apart from `useEventName`, which reads Google Analytics' names, so a page outside Google
 * Analytics (an SEO Report) names an event the same way without reading them.
 */
export function wordsOf(eventName: string): string {
  const words = eventName.replace(/[_-]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : eventName;
}
