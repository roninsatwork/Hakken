import { fireEvent, renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { describe, expect, it, vi } from "vitest";

import { DataTable, type DataTableColumn } from "./DataTable";
import { TableBar } from "./TableBar";

/**
 * Two jobs here, and the second is the one that matters.
 *
 * The first is the ordinary one: the table renders, searches, pages and reports
 * empty correctly.
 *
 * The second is pinning the *standard shape*. Every screen in the app renders
 * through this, so these assertions are the app's house style expressed as a
 * test — one search box, one table, a footer that is always there, the same row
 * and cell classes the two reference screens use. A source scan can tell you a
 * screen imported the right thing; only rendering it tells you it produced the
 * right thing, and the faults found on 2026-08-16 were all of the second kind.
 */

type Person = { id: string; name: string; role: string };

const PEOPLE: Person[] = [
  { id: "1", name: "Ada Lovelace", role: "Admin" },
  { id: "2", name: "Grace Hopper", role: "User" },
];

const COLUMNS: DataTableColumn<Person>[] = [
  { key: "name", header: "Name", cell: (p) => p.name },
  { key: "role", header: "Role", align: "right", cell: (p) => p.role },
];

const EMPTY = { icon: <span aria-hidden="true">icon</span>, label: "Nobody here" };

const renderTable = (props: Partial<Parameters<typeof DataTable<Person>>[0]> = {}) =>
  render(
    <DataTable<Person>
      rows={PEOPLE}
      columns={COLUMNS}
      rowKey={(p) => p.id}
      empty={EMPTY}
      {...props}
    />
  );

describe("DataTable", () => {
  it("renders a row per record and a cell per column", () => {
    renderTable();

    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    expect(screen.getByText("Grace Hopper")).toBeInTheDocument();
    expect(document.querySelectorAll("tbody tr")).toHaveLength(2);
    expect(document.querySelectorAll("tbody tr")[0].querySelectorAll("td")).toHaveLength(2);
  });

  it("keeps its height while a new sort, filter or search loads, so the page does not jump to its top", () => {
    const height = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(640);
    try {
      const view = renderTable();
      const table = view.container.firstElementChild as HTMLElement;
      expect(table.style.minHeight).toBe("");
      view.rerender(<DataTable<Person> rows={undefined} columns={COLUMNS} rowKey={(p) => p.id} empty={EMPTY} />);
      expect(table.style.minHeight).toBe("640px");
      view.rerender(<DataTable<Person> rows={PEOPLE.slice(0, 1)} columns={COLUMNS} rowKey={(p) => p.id} empty={EMPTY} />);
      expect(table.style.minHeight).toBe("");
    } finally {
      height.mockRestore();
    }
  });

  it("shows the loading row while the query has not answered", () => {
    const { container } = renderTable({ rows: undefined });

    expect(container.querySelector(".animate-spin")).toBeInTheDocument();
    expect(screen.queryByText("Ada Lovelace")).not.toBeInTheDocument();
  });

  it("shows the empty state when there is nothing, not a blank table", () => {
    renderTable({ rows: [] });

    expect(screen.getByText("Nobody here")).toBeInTheDocument();
  });

  it("spans the empty and loading rows across every column", () => {
    // A colSpan that does not match the column count leaves a visible notch.
    const { rerender } = renderTable({ rows: [] });
    expect(document.querySelector("tbody td")).toHaveAttribute("colspan", "2");

    rerender(
      <DataTable<Person> rows={undefined} columns={COLUMNS} rowKey={(p) => p.id} empty={EMPTY} />
    );
    expect(document.querySelector("tbody td")).toHaveAttribute("colspan", "2");
  });

  it("passes search text up rather than filtering on screen", () => {
    const onChange = vi.fn();
    renderTable({ search: { value: "", onChange, placeholder: "Search people" } });

    fireEvent.change(screen.getByPlaceholderText("Search people"), { target: { value: "ada" } });

    expect(onChange).toHaveBeenCalledWith("ada");
  });

  it("shows every row it is given, even when the search box holds a term", () => {
    // The search value must not filter anything here. The table holds one page
    // at a time, so filtering the rendered rows would search a fifteen-row
    // window and call it a result — the server does the filtering and hands back
    // what matched. Asserted with a term that matches only one of the two rows,
    // because an empty term would pass whether this filtered or not.
    renderTable({ search: { value: "ada", onChange: vi.fn(), placeholder: "Search people" } });

    expect(document.querySelectorAll("tbody tr")).toHaveLength(2);
    expect(screen.getByText("Grace Hopper")).toBeInTheDocument();
  });

  it("calls back with the row that was clicked", () => {
    const onRowClick = vi.fn();
    renderTable({ onRowClick });

    fireEvent.click(screen.getByText("Grace Hopper"));

    expect(onRowClick).toHaveBeenCalledWith(PEOPLE[1]);
  });

  // A row that opens a page has plain words and no link of its own, so it's a stop for Tab and opens on Enter.
  it("opens a row from the keyboard, as the mouse does", () => {
    const onRowClick = vi.fn();
    renderTable({ onRowClick });

    const row = screen.getByText("Grace Hopper").closest("tr") as HTMLElement;
    expect(row).toHaveAttribute("tabindex", "0");
    fireEvent.keyDown(row, { key: "Enter" });

    expect(onRowClick).toHaveBeenCalledWith(PEOPLE[1]);
  });

  it("leaves rows unclickable when no handler is given", () => {
    renderTable();

    expect(document.querySelector("tbody tr")).not.toHaveClass("cursor-pointer");
  });

  it("does not offer the pointer on a row that cannot be clicked", () => {
    // A directory lists pending invitations beside people. The invitation must
    // not take the pointer and the hover and then do nothing — that reads as a
    // broken screen rather than a deliberate one.
    const onRowClick = vi.fn();
    renderTable({ onRowClick, rowClickable: (person) => person.id !== "1" });

    const [first, second] = document.querySelectorAll("tbody tr");
    expect(first).not.toHaveClass("cursor-pointer");
    expect(second).toHaveClass("cursor-pointer");

    fireEvent.click(screen.getByText("Ada Lovelace"));
    expect(onRowClick).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText("Grace Hopper"));
    expect(onRowClick).toHaveBeenCalledWith(PEOPLE[1]);
  });

  it("opens more about a row beneath it, across the table, from its arrow or the row", () => {
    // An assistant's answer under its row (Anthony, 2026-10-05): one table, not a second box.
    renderTable({
      rowDetail: {
        label: (person) => `About ${person.name}`,
        content: (person) => (person.id === "1" ? <p>Wrote the first program.</p> : null),
      },
    });

    const arrow = screen.getByRole("button", { name: "About Ada Lovelace" });
    expect(arrow).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Wrote the first program.")).not.toBeInTheDocument();
    // A row with nothing to open has no arrow, and is not offered as clickable.
    expect(screen.queryByRole("button", { name: "About Grace Hopper" })).not.toBeInTheDocument();
    expect(document.querySelectorAll("tbody tr")[1]).not.toHaveClass("cursor-pointer");

    fireEvent.click(arrow);
    expect(arrow).toHaveAttribute("aria-expanded", "true");
    const detail = screen.getByText("Wrote the first program.").closest("td") as HTMLElement;
    expect(detail).toHaveAttribute("colspan", String(COLUMNS.length));
    expect(document.getElementById(arrow.getAttribute("aria-controls") ?? "")).toContainElement(detail);

    fireEvent.click(screen.getByText("Ada Lovelace"));
    expect(screen.queryByText("Wrote the first program.")).not.toBeInTheDocument();
  });

  it("draws the load-more footer, and its button only when there is more", () => {
    const onLoadMore = vi.fn();
    const { rerender } = renderTable({
      footer: { mode: "loadMore", visibleCount: 2, canLoadMore: true, isLoading: false, onLoadMore },
    });

    expect(screen.getByText("Showing 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(onLoadMore).toHaveBeenCalledTimes(1);

    rerender(
      <DataTable<Person>
        rows={PEOPLE}
        columns={COLUMNS}
        rowKey={(p) => p.id}
        empty={EMPTY}
        footer={{ mode: "loadMore", visibleCount: 2, canLoadMore: false, isLoading: false, onLoadMore }}
      />
    );

    // The bar stays; only the button goes. A footer that disappears entirely was
    // one of the two faults this component exists to stop.
    expect(screen.getByText("Showing 2")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
  });

  it("draws the paged footer with page controls", () => {
    const onPageChange = vi.fn();
    renderTable({
      footer: {
        mode: "paged",
        page: 1,
        totalPages: 2,
        totalCount: 20,
        pageSize: 15,
        isLoading: false,
        onPageChange,
      },
    });

    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Next"));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });
});

describe("the standard shape every screen inherits", () => {
  it("puts the search box in one box, not a box inside a box", () => {
    // The workspace directory shipped its search inside a second bordered
    // wrapper. Nothing in the code looked wrong; it just did not match.
    const { container } = renderTable({
      search: { value: "", onChange: vi.fn(), placeholder: "Search people" },
    });

    // The search's own box is the only line round it (`ControlsBox`): the search inside draws none.
    const input = screen.getByPlaceholderText("Search people");
    let bordered = 0;
    for (let node = input.parentElement; node && node !== container; node = node.parentElement) {
      if (/(?:^|\s)border(?:\s|$)/.test(node.className) && node.dataset.part !== "search") bordered += 1;
    }

    expect(bordered).toBe(1);
  });

  it("puts the search and filters in a box of their own, above the table's box", () => {
    // Anthony, 17 December 2026, on the SEO Reports canvas: inside the table's box the search read as a row ("this
    // looks like one table with three rows"), so "split the table out onto 2 boxes with the gap between them", then
    // "that's the new style - and every table should follow this style". It replaces the rule of 26 November.
    const { container } = renderTable({
      search: { value: "", onChange: vi.fn(), placeholder: "Search people" },
      filters: <button type="button">Show</button>,
      cardHeader: <div data-testid="title">People</div>,
    });

    const box = container.querySelector('[data-part="table"]');
    const controls = container.querySelector('[data-part="table-controls"]');
    expect(box?.contains(screen.getByPlaceholderText("Search people"))).toBe(false);
    expect(controls?.contains(screen.getByPlaceholderText("Search people"))).toBe(true);
    expect(controls?.contains(screen.getByRole("button", { name: "Show" }))).toBe(true);
    expect(controls?.nextElementSibling).toBe(box);
    expect(controls?.parentElement).toHaveClass("gap-4");
    // A title stays at the top of the table's own box.
    expect(box?.firstElementChild).toBe(screen.getByTestId("title"));
  });

  it("puts a table bar's download above the search and filters, outside the table's box", () => {
    // Anthony, 17 December 2026: "lets put download CSV above the search and filter bar", then "this is not where i
    // asked them to be on our table component". The title stays at the top of the table's own box.
    const { container } = renderTable({
      search: { value: "", onChange: vi.fn(), placeholder: "Search people" },
      cardHeader: <TableBar footer={{ isLoading: false, totalCount: 2 }} noun="people" title="People" actions={<button type="button">Download CSV</button>} />,
    });

    // Since the same day, a titled table opens with its numbered bar: the title on it, the download on its right, then
    // the search box, then the table's box ("these section headings need to go into the pages").
    const box = container.querySelector('[data-part="table"]');
    const bar = container.querySelector('[data-part="section-bar"]');
    const controls = container.querySelector('[data-part="table-controls"]');
    expect(box?.contains(screen.getByRole("button", { name: "Download CSV" }))).toBe(false);
    expect(bar?.querySelector('[data-part="table-download"]')?.contains(screen.getByRole("button", { name: "Download CSV" }))).toBe(true);
    expect(bar?.nextElementSibling).toBe(controls);
    expect(bar?.contains(screen.getByRole("heading", { name: "People" }))).toBe(true);
    expect(box?.contains(screen.getByRole("heading", { name: "People" }))).toBe(false);
  });

  it("keeps an untitled table's download above the search, on its own", () => {
    const { container } = renderTable({
      search: { value: "", onChange: vi.fn(), placeholder: "Search people" },
      cardHeader: <TableBar footer={{ isLoading: false, totalCount: 2 }} noun="people" actions={<button type="button">Download CSV</button>} />,
    });

    const download = container.querySelector('[data-part="table-download"]');
    expect(download?.nextElementSibling).toBe(container.querySelector('[data-part="table-controls"]'));
    expect(container.querySelector('[data-part="section-bar"]')).toBeNull();
  });

  it("ends a row that opens a page in an arrow, and only that kind of row", () => {
    // Anthony, 17 December 2026: "i dont want that text clickable only the row".
    const { container } = renderTable({ onRowClick: vi.fn() });
    const firstRow = container.querySelector("tbody tr");
    expect(firstRow?.querySelectorAll("td")).toHaveLength(3);
    expect(firstRow?.lastElementChild?.querySelector("svg")).not.toBe(null);
    // Only a picture: a screen reader hears the table's own headings and cells, no more.
    expect(firstRow?.lastElementChild).toHaveAttribute("aria-hidden", "true");
    expect(screen.getAllByRole("columnheader")).toHaveLength(2);

    const plain = renderTable({}).container.querySelector("tbody tr");
    expect(plain?.querySelectorAll("td")).toHaveLength(2);
  });

  it("renders exactly one table and one search box", () => {
    const { container } = renderTable({
      search: { value: "", onChange: vi.fn(), placeholder: "Search people" },
    });

    expect(container.querySelectorAll("table")).toHaveLength(1);
    expect(container.querySelectorAll("input")).toHaveLength(1);
  });

  it("never nests a table inside a table", () => {
    // Two governance screens shipped this in Phase 2 by passing a <table> into
    // the shell, which draws its own. Impossible to express here, and asserted
    // so it stays impossible.
    const { container } = renderTable();

    expect(container.querySelector("table table")).toBeNull();
  });

  it("uses the house row and cell styling from the reference screens", () => {
    renderTable();

    const row = document.querySelector("tbody tr");
    expect(row).toHaveClass("border-b", "border-line-faint", "hover:bg-foreground/[0.02]");
    expect(row?.querySelector("td")).toHaveClass("px-3", "py-3");
  });

  it("keeps a right-aligned column right-aligned in header and body alike", () => {
    renderTable();

    expect(screen.getByText("Role")).toHaveClass("text-right");
    expect(screen.getByText("Admin")).toHaveClass("text-right");
  });
});

/**
 * Headings that order the list (Anthony, 2026-09-26, showing Ahrefs: "the
 * table heading clickable so I can sort them"). The table only draws the
 * order and says which heading was pressed; the screen decides what that
 * means, and orders the whole list on the server.
 */
describe("headings that order the list", () => {
  const SORTABLE: DataTableColumn<Person>[] = [
    { key: "name", header: "Name", sortable: true, cell: (p) => p.name },
    { key: "role", header: "Role", align: "right", sortable: true, cell: (p) => p.role },
    { key: "notes", header: "Notes", cell: () => "–" },
  ];

  it("makes a sortable heading a button that names its column", () => {
    const onSort = vi.fn();
    renderTable({ columns: SORTABLE, sort: { key: "name", direction: "asc", onSort } });

    fireEvent.click(screen.getByRole("button", { name: "Role" }));
    fireEvent.click(screen.getByRole("button", { name: "Name" }));

    expect(onSort.mock.calls).toEqual([["role"], ["name"]]);
  });

  it("tells a screen reader which column leads, and which way", () => {
    renderTable({ columns: SORTABLE, sort: { key: "role", direction: "desc", onSort: vi.fn() } });

    const [name, role, notes] = screen.getAllByRole("columnheader");
    expect(name).toHaveAttribute("aria-sort", "none");
    expect(role).toHaveAttribute("aria-sort", "descending");
    expect(notes).not.toHaveAttribute("aria-sort");
  });

  it("leaves other headings as words, and every heading of a table given no order", () => {
    const { unmount } = renderTable({ columns: SORTABLE, sort: { key: "name", direction: "asc", onSort: vi.fn() } });
    expect(screen.queryByRole("button", { name: "Notes" })).not.toBeInTheDocument();
    unmount();

    renderTable({ columns: SORTABLE });
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.getByRole("columnheader", { name: "Name" })).not.toHaveAttribute("aria-sort");
  });

  it("keeps the heading's own capitals, which a button would otherwise reset", () => {
    renderTable({ columns: SORTABLE, sort: { key: "name", direction: "asc", onSort: vi.fn() } });

    expect(screen.getByRole("button", { name: "Name" }).className).toContain("[text-transform:inherit]");
  });
});

/**
 * The three things Content gap needed to be laid out as Ahrefs lays out its
 * content gap (Anthony, 2026-09-30): a heading over each competitor's pair of
 * columns, the first column kept in place as a wide table scrolls, and a cell
 * tinted by its own row.
 */
describe("a table laid out like a comparison", () => {
  const WIDE: DataTableColumn<Person>[] = [
    { key: "name", header: "Name", cell: (p) => p.name },
    { key: "role", header: "Role", cell: (p) => p.role },
    { key: "badge", header: "Badge", cell: (p) => p.id, cellClassName: (p) => (p.role === "Admin" ? "bg-info/10" : "") },
  ];

  it("names a group of columns in a row above their headings", () => {
    renderTable({
      columns: WIDE,
      headerGroups: [{ key: "name", span: 1 }, { key: "rest", span: 2, label: "pixelfield.co.uk" }],
    });

    const group = screen.getByRole("columnheader", { name: "pixelfield.co.uk" });
    expect(group).toHaveAttribute("colspan", "2");
    expect(group).toHaveAttribute("scope", "colgroup");
    // An unnamed group is no heading at all: an empty heading names nothing.
    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["pixelfield.co.uk", "Name", "Role", "Badge"]);
  });

  it("keeps the first column in place, heading and cells, and nothing else", () => {
    renderTable({ columns: WIDE, stickyFirstColumn: true, headerGroups: [{ key: "name", span: 1 }, { key: "rest", span: 2, label: "Group" }] });

    expect(screen.getByRole("columnheader", { name: "Name" }).className).toContain("sticky");
    expect(screen.getByRole("cell", { name: "Ada Lovelace" }).className).toContain("sticky");
    expect(screen.getByRole("cell", { name: "Admin" }).className).not.toContain("sticky");
    expect(screen.getByRole("columnheader", { name: "Group" }).className).not.toContain("sticky");
  });

  it("tints a cell by its own row", () => {
    renderTable({ columns: WIDE });

    expect(screen.getByRole("cell", { name: "1" }).className).toContain("bg-info/10");
    expect(screen.getByRole("cell", { name: "2" }).className).not.toContain("bg-info/10");
  });
});
