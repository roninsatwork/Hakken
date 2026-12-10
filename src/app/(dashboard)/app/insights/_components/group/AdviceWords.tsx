import type { ReactNode } from "react";
import Link from "next/link";

/**
 * The pages a group's What to do names, picked out of its words so each opens its page (nothing hidden). Moved here
 * from the topic pages when they went (Anthony, 9 December 2026: "remove the detail pages for the sub topics down").
 */

/** A link inside a sentence, in the colour every link in the app's words has. */
export function InlineLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="text-info hover:underline">{children}</Link>;
}

/** A page's path from its full address, or the address as it is when it isn't one. */
export function pathOf(address: string): string {
  try {
    return new URL(address).pathname;
  } catch {
    return address;
  }
}

/** A path with one closing slash, so "/a" and "/a/" are one page. */
export const samePage = (page: string) => `${pathOf(page).replace(/\/+$/, "")}/`.toLowerCase();

/** A page named in the words: a website's address with its path, or a path alone. A shop's may end ".html", and a sentence's full stop is never part of one. */
const ADDRESS = /((?:[a-z0-9-]+\.)+[a-z]{2,}\/[\w\-/%+~]*(?:\.(?:html?|php|aspx?)\b)?|(?<![\w.])\/[a-z0-9][\w\-/%+~]*(?:\.(?:html?|php|aspx?)\b)?)/gi;

/** Words with the pages named in them picked out. */
export function splitAddresses(text: string): Array<{ text: string; address: boolean }> {
  return text.split(ADDRESS).map((part, at) => ({ text: part, address: at % 2 === 1 })).filter((part) => part.text !== "");
}
