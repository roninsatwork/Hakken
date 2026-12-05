import { describe, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";

import { AccessLevelProvider, WriteButton } from "./AccessLevel";
import { PagePrimaryAction } from "./PageHeader";
import { RowIconButton } from "./Table";
import { SaveAction } from "./SaveControls";

/**
 * The oversight roles read admin screens and write nothing.
 *
 * Hiding their controls screen by screen would mean editing every admin page
 * and having the next page anyone writes default to showing buttons that fail
 * when pressed. The shared components carry the rule instead, so these tests
 * cover every screen built from them at once — including screens that do not
 * exist yet.
 *
 * This is presentation. The permission is enforced in Convex, and
 * `convex/authz.test.ts` is what proves it.
 */
function renderAs(role: string | undefined, ui: React.ReactNode) {
  return render(<AccessLevelProvider role={role}>{ui}</AccessLevelProvider>);
}

describe("admin write controls follow the caller's role", () => {
  test("an administrator sees the primary action", () => {
    renderAs("ADMIN", <PagePrimaryAction>Create agent</PagePrimaryAction>);

    expect(screen.getByRole("button", { name: "Create agent" })).toBeTruthy();
  });

  test("a super admin sees the primary action", () => {
    renderAs("SUPER_ADMIN", <PagePrimaryAction>Create agent</PagePrimaryAction>);

    expect(screen.getByRole("button", { name: "Create agent" })).toBeTruthy();
  });

  test.each(["READ_ONLY", "AUDITOR"])("%s sees no primary action at all", (role) => {
    renderAs(role, <PagePrimaryAction>Create agent</PagePrimaryAction>);

    // Absent rather than disabled: a greyed-out button invites the reader to
    // work out why it will not press.
    expect(screen.queryByRole("button", { name: "Create agent" })).toBeNull();
  });

  test.each(["READ_ONLY", "AUDITOR"])("%s sees no save button", (role) => {
    renderAs(role, <SaveAction isSaving={false} label="Save" savingLabel="Saving" />);

    expect(screen.queryByRole("button", { name: /save/i })).toBeNull();
  });

  test.each(["READ_ONLY", "AUDITOR"])("%s sees no delete action on a row", (role) => {
    renderAs(
      role,
      <RowIconButton label="Delete" tone="danger" onClick={vi.fn()}>
        <span />
      </RowIconButton>
    );

    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  });

  test.each(["READ_ONLY", "AUDITOR"])("%s can still open a record, or the list is useless", (role) => {
    renderAs(
      role,
      <RowIconButton navigates label="Configure" onClick={vi.fn()}>
        <span />
      </RowIconButton>
    );

    expect(screen.getByRole("button", { name: "Configure" })).toBeTruthy();
  });

  test("a component rendered with no provider keeps its controls", () => {
    // Everything outside the admin layout must behave exactly as before, or
    // adding these roles would have quietly stripped buttons elsewhere.
    render(<PagePrimaryAction>Create agent</PagePrimaryAction>);

    expect(screen.getByRole("button", { name: "Create agent" })).toBeTruthy();
  });
});

/**
 * `WriteButton` is a drop-in for `<button>` used by the ~50 admin screens
 * that carry their own buttons rather than the shared page and table
 * components. It must behave identically for anyone who can write, or swapping
 * the tag would have changed those screens for everybody.
 */
describe("WriteButton", () => {
  test("behaves exactly like a button for someone who can write", async () => {
    const onClick = vi.fn();
    renderAs(
      "SUPER_ADMIN",
      <WriteButton type="submit" onClick={onClick} className="x" disabled={false}>
        Save changes
      </WriteButton>
    );

    const button = screen.getByRole("button", { name: "Save changes" });
    expect(button.getAttribute("type")).toBe("submit");
    expect(button.className).toBe("x");

    button.click();
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  test.each(["READ_ONLY", "AUDITOR"])("%s never sees it, so it can never be pressed", (role) => {
    const onClick = vi.fn();
    renderAs(role, <WriteButton onClick={onClick}>Delete everything</WriteButton>);

    expect(screen.queryByRole("button", { name: "Delete everything" })).toBeNull();
    expect(onClick).not.toHaveBeenCalled();
  });

  test("outside the admin layout it is an ordinary button", () => {
    render(<WriteButton>Save changes</WriteButton>);

    expect(screen.getByRole("button", { name: "Save changes" })).toBeTruthy();
  });
});

/**
 * The client's own screens (clients-make-their-own-changes-plan-2026-12-05.md): there, a company's ordinary members
 * change things too, so only the oversight roles lose the buttons. On admin's screens a member could not write at all.
 */
describe("on the client's own screens", () => {
  const asOnApp = (role: string | undefined) =>
    render(<AccessLevelProvider role={role} policy="app"><PagePrimaryAction>Add a search</PagePrimaryAction></AccessLevelProvider>);

  test.each(["USER", "ADMIN", "SUPER_ADMIN"])("%s sees the primary action", (role) => {
    asOnApp(role);
    expect(screen.getByRole("button", { name: "Add a search" })).toBeTruthy();
  });

  test.each(["READ_ONLY", "AUDITOR"])("%s sees no primary action", (role) => {
    asOnApp(role);
    expect(screen.queryByRole("button", { name: "Add a search" })).toBeNull();
  });

  test("on admin's screens a member sees none, as before", () => {
    renderAs("USER", <PagePrimaryAction>Add a search</PagePrimaryAction>);
    expect(screen.queryByRole("button", { name: "Add a search" })).toBeNull();
  });
});
