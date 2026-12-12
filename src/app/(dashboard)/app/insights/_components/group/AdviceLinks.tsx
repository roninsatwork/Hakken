"use client";

import { Fragment, useCallback, type ReactNode } from "react";
import type { Id } from "@/convex/_generated/dataModel";
import { InlineLink, pathOf, samePage, splitAddresses } from "./AdviceWords";
import { groupSiteHref, groupSitePageHref, yourPageHref } from "../topicHrefs";
import type { Group, TopicsModel } from "../topicsModel";

/**
 * The pages What to do names, opening from the eye's panel. What to do is written by the eye when it's pressed, never shown
 * on the page (Anthony, 12 December 2026: "Just remove them from the all the pages and wire into the eye";
 * advice-in-ask-hakken-2026-12-12.md). Each page named opens its page in Topics Compared, as it did on the page.
 */

/**
 * On the whole website's page: your page opens Your pages, and a tracked website's page opens in the group it ranks in. A page
 * no group knows stays words.
 */
export function useWebsiteLinked(siteId: Id<"companyWebsites">, model: TopicsModel): (text: string) => ReactNode {
  return useCallback((text: string): ReactNode => {
    const hrefOf = (host: string, path: string) => {
      if (host === model.host) return yourPageHref(siteId, path);
      const topic = model.topics.find((each) => { const page = each.sites[host]?.page; return !!page && samePage(page) === samePage(path); });
      return topic ? groupSitePageHref(siteId, topic.groupKey, host, topic.sites[host]?.page ?? path) : null;
    };
    return splitAddresses(text).map((part, at) => {
      const slash = part.text.indexOf("/");
      const href = part.address ? hrefOf(slash > 0 ? part.text.slice(0, slash) : model.host, part.text.slice(slash)) : null;
      return href ? <InlineLink key={at} href={href}>{part.text}</InlineLink> : part.text;
    });
  }, [siteId, model]);
}

/**
 * On a key topic's page: every page the words name is one ranking in the group's topics, yours or a tracked website's, and a
 * tracked website named on its own opens its keywords in the group ("always the detail"). A path alone is always your page,
 * as the specialist writes it, though a tracked website may have one at the same path.
 */
export function useGroupLinked(siteId: Id<"companyWebsites">, group: Group, own: string): (text: string) => ReactNode {
  return useCallback((text: string): ReactNode => {
    const hrefOf = (host: string, path: string) => (host === own ? yourPageHref(siteId, path) : groupSitePageHref(siteId, group.id, host, path));
    const tracked = Object.keys(group.sites).filter((host) => host !== own);
    const withWebsites = (words: string): ReactNode =>
      words.split(/((?:[a-z0-9-]+\.)+[a-z]{2,})/i).map((word, at) => (tracked.includes(word) ? <InlineLink key={at} href={groupSiteHref(siteId, group.id, word)}>{word}</InlineLink> : word));
    return splitAddresses(text).map((part, at) => {
      if (!part.address) return <Fragment key={at}>{withWebsites(part.text)}</Fragment>;
      const slash = part.text.indexOf("/");
      const named = slash > 0 ? { host: part.text.slice(0, slash), path: part.text.slice(slash) } : { host: own, path: part.text };
      const host = Object.keys(group.sites).find((each) => each.replace(/^www\./, "").toLowerCase() === named.host.replace(/^www\./, "").toLowerCase()) ?? named.host;
      return <InlineLink key={at} href={hrefOf(host, pathOf(named.path))}>{part.text}</InlineLink>;
    });
  }, [siteId, group, own]);
}
