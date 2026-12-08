"use client";

import { useEffect, useRef } from "react";

/**
 * Runs `then`, with the # it was, when a link to one of `hashes` on this page is followed, or the page opens at one: a
 * figure box opening the details under its own chart on the SEO Report (`#pages-up-and-down-details`; Anthony,
 * 7 December 2026: "drop the detail pages, i don't want them to leave the report").
 *
 * The app's links change the address's # without the browser's `hashchange` (Next.js writes it with `pushState`), so a
 * press on such a link is caught as it happens, as well as a `hashchange` and the address the page opened at.
 */
export function useHashOpens(hashes: readonly string[], then: (hash: string) => void): void {
  const run = useRef(then);
  useEffect(() => {
    run.current = then;
  });
  const key = hashes.join(" ");
  useEffect(() => {
    const wanted = new Set(key.split(" ").filter(Boolean));
    const check = () => {
      if (wanted.has(window.location.hash)) run.current(window.location.hash);
    };
    const onPress = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (link instanceof HTMLAnchorElement && wanted.has(link.hash) && link.pathname === window.location.pathname) run.current(link.hash);
    };
    check();
    window.addEventListener("hashchange", check);
    document.addEventListener("click", onPress);
    return () => {
      window.removeEventListener("hashchange", check);
      document.removeEventListener("click", onPress);
    };
  }, [key]);
}
