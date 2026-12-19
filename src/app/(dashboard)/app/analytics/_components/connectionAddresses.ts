import { isCopyAddress } from "@/convex/utils/analyticsAddresses";
import type { AnalyticsStatus } from "./useAnalytics";

type Connection = NonNullable<AnalyticsStatus["connection"]>;
export type HeldAddress = Connection["addressesRead"][number];

/** What an address is to the website, in the words beside it on Connection's addresses page. */
export type AddressWhy = "OWN" | "SAME_DOMAIN" | "REACHED" | "NOT_REACHED" | "COPY" | "OTHER";
export type AddressRow = { host: string; held: HeldAddress | null; own: boolean; why: AddressWhy; events: number };

/** Why an address's events count or not. */
function whyOf(address: HeldAddress): AddressWhy {
  if (address.kind === "OTHER_DOMAIN") return address.reached ? "REACHED" : "NOT_REACHED";
  return address.kind;
}

/** The website's own addresses, always counted; those read for events, each with its tick; the rest, with none to count. */
export function addressRowsOf(connection: Connection, host: string): AddressRow[] {
  const held = connection.addressesRead;
  const listed = new Set(held.map((address) => address.host));
  const hostEvents = new Map((connection.hostConversions ?? []).map((one) => [one.host, one.conversions]));
  return [
    ...connection.addresses.map((own): AddressRow => ({ host: own, held: null, own: true, why: "OWN", events: hostEvents.get(own) ?? 0 })),
    ...held.map((address): AddressRow => ({ host: address.host, held: address, own: false, why: whyOf(address), events: address.events.reduce((sum, event) => sum + event.month, 0) })),
    ...connection.otherAddresses.filter((other) => !listed.has(other.toLowerCase())).map((other): AddressRow => ({ host: other, held: null, own: false, why: isCopyAddress(other, host) ? "COPY" : "OTHER", events: 0 })),
  ];
}
