import type { Id } from "@/convex/_generated/dataModel";

type Site = Id<"companyWebsites"> | string;
const base = (siteId: Site) => `/app/insights/${siteId}/topics`;
const part = (value: string) => encodeURIComponent(value);

/** Where each Topics screen opens (the canvas's addresses, `main.tsx.txt`'s SEGMENT). */
export const topicsHref = (siteId: Site) => base(siteId);
export const everyTopicHref = (siteId: Site) => `${base(siteId)}/every`;
export const groupHref = (siteId: Site, groupKey: string) => `${base(siteId)}/group/${part(groupKey)}`;
export const topicHref = (siteId: Site, topicKey: string) => `${base(siteId)}/${part(topicKey)}`;
/** A group's websites, from "See each website's keywords and pages" on its chart of who covers its topics. */
export const groupSitesHref = (siteId: Site, groupKey: string) => `${groupHref(siteId, groupKey)}/websites`;
/** How a tracked website's keywords in a group open: its pages, or its keywords narrowed to its top 3 or those you're missing. */
export type GroupSiteOpening = { show?: "pages"; place?: "top"; you?: "missing" };
const openingOf = (opening: GroupSiteOpening) => Object.entries(opening).filter(([, value]) => value).map(([key, value]) => `&${key}=${value}`).join("");
export const groupSiteHref = (siteId: Site, groupKey: string, host: string, opening: GroupSiteOpening = {}) => `${groupSitesHref(siteId, groupKey)}/site?host=${part(host)}${openingOf(opening)}`;
/** A tracked website's page in a group, opening on its top 3 with `place`. */
export const groupSitePageHref = (siteId: Site, groupKey: string, host: string, page: string, opening: Pick<GroupSiteOpening, "place"> = {}) => `${groupSitesHref(siteId, groupKey)}/page?host=${part(host)}&path=${part(page)}${openingOf(opening)}`;
export const topicPartHref = (siteId: Site, topicKey: string, page: "links" | "questions" | "ai-overviews" | "pages" | "keywords" | "missing" | "subtopics") => `${topicHref(siteId, topicKey)}/${page}`;
/** A topic's pages with one website's ticked, as a keyword's "Who ranks for it" opens them. */
export const sitePagesHref = (siteId: Site, topicKey: string, host: string) => `${topicPartHref(siteId, topicKey, "pages")}?site=${part(host)}`;
export const subtopicHref = (siteId: Site, topicKey: string, subtopicKey: string) => `${topicHref(siteId, topicKey)}/subtopics/${part(subtopicKey)}`;
export const keywordHref = (siteId: Site, topicKey: string, keyword: string) => `${topicHref(siteId, topicKey)}/keyword?k=${part(keyword)}`;
/** A website's page in a topic: yours opens as your page, a tracked website's as theirs. */
export const sitePageHref = (siteId: Site, topicKey: string, host: string, page: string) => `${topicHref(siteId, topicKey)}/page?host=${part(host)}&path=${part(page)}`;
export const yourPagesHref = (siteId: Site) => `${base(siteId)}/your-pages`;
export const yourPageHref = (siteId: Site, page: string) => `${base(siteId)}/your-pages/page?path=${part(page)}`;
