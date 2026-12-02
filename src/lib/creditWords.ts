import { formatExactGBP } from "@/src/lib/currency";

/** English as Hakken writes it, British: "1 November 2027", never "November 1, 2027". */
const intlLocale = (locale: string) => (locale === "en" ? "en-GB" : locale);

/**
 * How Plan and credits and the client's Credits page say a pack, a month and a day (plans-and-credit-packs-plan-
 * 2026-12-02.md), shared so both read the same.
 */

/** A `YYYY-MM` month as people say it: "December 2026". */
export function monthName(month: string, locale: string): string {
  return new Intl.DateTimeFormat(intlLocale(locale), { month: "long", year: "numeric", timeZone: "UTC" }).format(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 15));
}

/** A month's name alone: "December". */
export function monthOnly(at: number, locale: string): string {
  return new Intl.DateTimeFormat(intlLocale(locale), { month: "long", timeZone: "Europe/London" }).format(at);
}

/** A day as the drawings say it: "1 November 2027". */
export function dayName(at: number, locale: string): string {
  return new Intl.DateTimeFormat(intlLocale(locale), { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" }).format(at);
}

/** A table's short day: "1 Nov 2027". */
export function shortDay(at: number, locale: string): string {
  return new Intl.DateTimeFormat(intlLocale(locale), { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" }).format(at);
}

/** A day and month: "1 January". */
export function dayMonth(at: number, locale: string): string {
  return new Intl.DateTimeFormat(intlLocale(locale), { day: "numeric", month: "long", timeZone: "Europe/London" }).format(at);
}

/** A moment's day with its weekday: "Wednesday 2 December". */
export function weekdayName(at: number, locale: string): string {
  return new Intl.DateTimeFormat(intlLocale(locale), { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/London" }).format(at);
}

export const pounds = (value: number) => formatExactGBP(value);
