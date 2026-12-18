import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { TABLE_PAGE_KEY, useTickFilter } from "./useSiteParam";

const nav = vi.hoisted(() => ({ search: "", replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/app/analytics/site_1/campaigns",
  useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const PLACES = ["googleAds", "email", "Knobs, small"] as const;
const open = (search: string, options?: Parameters<typeof useTickFilter<string>>[2], choices: readonly string[] = PLACES) => {
  nav.search = search;
  return renderHook(() => useTickFilter<string>("from", choices, options)).result;
};
/** What the address says of the filter after a press. */
const wrote = () => new URLSearchParams(String(nav.replace.mock.calls.at(-1)?.[0]).split("?")[1] ?? "").get("from");

beforeEach(() => nav.replace.mockClear());

/** A list's filter is a tick menu kept in the address, every choice ticked to start (Anthony, 2026-11-26). */
describe("useTickFilter", () => {
  test("untouched, everything is ticked and the list is held to nothing", () => {
    expect(open("").current).toMatchObject({ ticked: [...PLACES], picked: undefined });
  });

  test("an address saved while the filter picked one choice opens on it, and one that said every choice opens on them all", () => {
    expect(open("from=email").current.picked).toEqual(["email"]);
    for (const word of ["all", "every", "everywhere"]) expect(open(`from=${word}`).current).toMatchObject({ ticked: [...PLACES], picked: undefined });
  });

  test("several ticked stay in the address, a comma in a name and all, and the table starts again at page one", () => {
    const filter = open(`from=email&${TABLE_PAGE_KEY}=4`);
    act(() => filter.current.set(["email", "Knobs, small"]));
    const address = String(nav.replace.mock.calls.at(-1)?.[0]);
    expect(address).not.toContain(`${TABLE_PAGE_KEY}=4`);
    const again = open(address.split("?")[1]);
    expect(again.current.picked).toEqual(["email", "Knobs, small"]);
  });

  test("everything ticked again leaves the address, and nothing ticked is said, never read as everything", () => {
    const filter = open("from=email");
    act(() => filter.current.set([...PLACES]));
    expect(wrote()).toBeNull();
    act(() => filter.current.set([]));
    expect(open(`from=${wrote()}`).current).toMatchObject({ ticked: [], picked: [] });
  });

  test("a screen that opens on some says so, and can be ticked whole", () => {
    const opening = ["googleAds", "email"];
    expect(open("", { opening }).current).toMatchObject({ ticked: opening, picked: opening });
    const filter = open("", { opening });
    act(() => filter.current.set([...PLACES]));
    expect(wrote()).toBe("every");
    expect(open("from=every", { opening }).current.picked).toBeUndefined();
  });

  test("an address from before, whose one choice has a comma in its name, opens on that choice", () => {
    expect(open("from=Knobs%2C+small").current.picked).toEqual(["Knobs, small"]);
    // Even before the choices have come, or when it isn't among them.
    expect(open("from=Knobs%2C+small", undefined, []).current.picked).toEqual(["Knobs, small"]);
    expect(open("from=Locks%2C+brass").current.picked).toEqual(["Locks, brass"]);
  });

  test("a tick that isn't in these dates is still in the menu, so it can be taken off", () => {
    expect(open("from=pinterest").current.all).toEqual([...PLACES, "pinterest"]);
    expect(open("").current.all).toEqual([...PLACES]);
  });

  test("a place not in these dates is kept for the list to answer, unless the choices never change", () => {
    expect(open("from=pinterest").current).toMatchObject({ ticked: ["pinterest"], picked: ["pinterest"] });
    expect(open("from=pinterest", { fixed: true }).current).toMatchObject({ ticked: [...PLACES], picked: undefined });
  });

  test("before its choices have come, an untouched filter holds the list to nothing and a chosen one to its choice", () => {
    expect(open("", undefined, []).current.picked).toBeUndefined();
    expect(open("from=email", undefined, []).current.picked).toEqual(["email"]);
  });
});
