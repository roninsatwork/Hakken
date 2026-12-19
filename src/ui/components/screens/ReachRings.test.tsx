import { fireEvent, renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReachRings, ringDots, type ReachDot } from "./ReachRings";

/** How many clicks away a page's other pages are (docs/design-system/components/ReachRings). */
const wide = (width: number) => vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width, height: 0, top: 0, left: 0, right: width, bottom: 0, x: 0, y: 0, toJSON: () => ({}) });
afterEach(() => vi.restoreAllMocks());

const DOTS: ReachDot[] = [
  { key: "/seo/", name: "/seo/", ring: 1, href: "/page?key=/seo/", words: "AI tools" },
  { key: "/blog/", name: "/blog/", ring: 2, href: "/page?key=/blog/" },
];
const rings = (dots = DOTS) => (
  <ReachRings
    centre={{ name: "/ai-agency/", figures: [{ value: "19th of 142", label: "Centrality" }] }}
    dots={dots}
    ringName={(ring) => `${ring} away`}
    label="The pages round /ai-agency/"
    hover={{ clicks: () => "clicks to /ai-agency/", words: "The words it links with" }}
  />
);

describe("ReachRings", () => {
  it("draws a ring for 1, 2 and 3 clicks and a link for each page, no wider than it needs on a wide screen", () => {
    wide(3_000);
    const { container } = render(rings());
    const chart = screen.getByRole("group", { name: "The pages round /ai-agency/" });
    expect(chart).toHaveAttribute("width", "680");
    expect(chart).not.toHaveAttribute("viewBox");
    for (const name of ["1 away", "2 away", "3 away"]) expect(screen.getByText(name)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "/seo/, 1 away" })).toHaveAttribute("href", "/page?key=/seo/");
    expect(container.querySelectorAll("[data-reach-dot]")).toHaveLength(3);
  });

  it("gets smaller in a narrow window, so nothing is cut off", () => {
    wide(400);
    render(rings());
    expect(screen.getByRole("group")).toHaveAttribute("width", "400");
  });

  it("names the page under the pointer, its clicks and the words it links with, and the page in the middle", () => {
    wide(800);
    const { container } = render(rings());
    const part = container.querySelector('[data-part="reach-rings"]')!;
    fireEvent.mouseMove(part, { clientX: 5, clientY: 5 });
    fireEvent.mouseEnter(screen.getByRole("link", { name: "/seo/, 1 away" }));
    expect(screen.getByText("“AI tools”")).toBeInTheDocument();
    fireEvent.mouseEnter([...container.querySelectorAll("[data-reach-dot]")].at(-1)!);
    expect(screen.getByText("19th of 142")).toBeInTheDocument();
    fireEvent.mouseLeave(part);
    expect(screen.queryByText("19th of 142")).not.toBeInTheDocument();
  });

  it("shows the same to a keyboard as it reaches each page", () => {
    wide(800);
    render(rings());
    fireEvent.focus(screen.getByRole("link", { name: "/blog/, 2 away" }));
    expect(screen.getByText("clicks to /ai-agency/")).toBeInTheDocument();
  });

  it("keeps crowded dots apart by drawing them smaller", () => {
    const many: ReachDot[] = Array.from({ length: 300 }, (_, at) => ({ key: `/p${at}/`, name: `/p${at}/`, ring: 3, href: "#" }));
    const [one, two] = ringDots(many, 1);
    expect(Math.hypot(one.x - two.x, one.y - two.y)).toBeGreaterThan(one.r * 2);
    expect(ringDots(DOTS, 1)[0].r).toBe(6);
  });
});
