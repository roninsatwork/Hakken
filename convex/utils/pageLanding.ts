"use node";

import { assertWorkflowTargetResolvesPublicly, fetchPinnedAddress } from "./safeWorkflowHttp";

/**
 * Where a ranking address lands, without reading the page (Anthony, 8 December 2026: "fix everything", after Topical
 * Authority counted pixelfield.co.uk's old city addresses as pages of their own when each sends people on to another).
 * Google can show an old address that now redirects; Topics counts it as the page it lands on.
 *
 * Every request goes through the platform's guard against private and internal addresses (`safeWorkflowHttp.ts`), as
 * the sitemap reader's do, checked again at each redirect. Only the answer's code and where it points are read: the
 * page itself is never downloaded.
 */

/** How long one address may take, each hop included. */
export const LANDING_TIMEOUT_MS = 10_000;

/** Redirects followed: bare to www, http to https, an old address to a new one and a spare. */
export const LANDING_REDIRECTS = 5;

const HEADERS = { "user-agent": "Mozilla/5.0 (compatible; PageCheck/1.0)", accept: "text/html, */*;q=0.5" };

/** Where it landed and the last answer's code, or why it couldn't be checked. */
export type Landing = { landedUrl: string; code: number } | { problem: string };

/** Follow an address's redirects to where it ends, without reading the page. */
export async function whereItLands(address: string): Promise<Landing> {
  let current: URL;
  try {
    current = new URL(address);
  } catch {
    return { problem: "NOT_AN_ADDRESS" };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LANDING_TIMEOUT_MS);
  try {
    for (let hop = 0; ; hop += 1) {
      if (current.protocol !== "https:" && current.protocol !== "http:") return { problem: "NOT_A_WEB_PAGE" };
      const addresses = await Promise.race([
        assertWorkflowTargetResolvesPublicly(current.toString()),
        new Promise<never>((_resolve, reject) => {
          controller.signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
        }),
      ]);
      const response = await fetchPinnedAddress(current.toString(), { method: "GET", headers: HEADERS, redirect: "manual", signal: controller.signal }, addresses[0].address);
      await response.body?.cancel().catch(() => undefined);
      const location = response.status >= 300 && response.status < 400 ? response.headers.get("location") : null;
      if (!location || hop >= LANDING_REDIRECTS) return { landedUrl: current.toString(), code: response.status };
      current = new URL(location, current);
    }
  } catch (error) {
    if (controller.signal.aborted) return { problem: "TIMEOUT" };
    if (error instanceof Error && /SSRF/.test(error.message)) return { problem: "REFUSED" };
    return { problem: "FAILED" };
  } finally {
    clearTimeout(timer);
  }
}
