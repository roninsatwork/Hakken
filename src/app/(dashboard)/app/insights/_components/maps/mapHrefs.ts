import type { Id } from "@/convex/_generated/dataModel";

type Site = Id<"companyWebsites"> | string;
const base = (siteId: Site) => `/app/insights/${siteId}/topical-maps`;
const part = (value: string) => encodeURIComponent(value);

/** Where each Topical Maps page opens (topical-maps-build-plan-2026-12-10.md, "The pages"). */
export const mapsFront = "/app/insights/topical-maps";
export const mapsHref = (siteId: Site) => base(siteId);
/** Every page on the website's maps, opening on those it has, those to improve, those to write or those a person changed. */
export type PagesShow = "have" | "improve" | "write" | "changed";
export const mapPagesHref = (siteId: Site, show?: PagesShow) => `${base(siteId)}/pages${show ? `?show=${show}` : ""}`;
export const mapTopicHref = (siteId: Site, groupKey: string) => `${base(siteId)}/topic/${part(groupKey)}`;
/** A key topic's plan, month by month, and every link on its map. */
export const mapPlanHref = (siteId: Site, groupKey: string) => `${mapTopicHref(siteId, groupKey)}/plan`;
export const mapLinksHref = (siteId: Site, groupKey: string) => `${mapTopicHref(siteId, groupKey)}/links`;
export const mapPageHref = (siteId: Site, groupKey: string, key: string) => `${mapTopicHref(siteId, groupKey)}/page/${part(key)}`;
export const mapSearchHref = (siteId: Site, groupKey: string, key: string, search: string) => `${mapPageHref(siteId, groupKey, key)}/search?q=${part(search)}`;
