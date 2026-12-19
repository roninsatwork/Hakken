import { renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, it, vi } from "vitest";
import { useScreenDay } from "@/src/test/realTime";
import { STATUS } from "@/src/test/googleAnalyticsFixtures";
import { useEventNoteFor } from "./useEventNote";
import type { AnalyticsStatus } from "./useAnalytics";

/**
 * What's worth knowing about an event, said on its own page since Connection's table went lean (Seven tables made lean,
 * 17 December 2026): the same words Connection's table said beside it.
 */
function Note({ status, event }: { status: AnalyticsStatus; event: string }) {
  return <p>{useEventNoteFor(status, event) ?? "nothing"}</p>;
}

const event = (eventName: string, change: Record<string, unknown> = {}) => ({ eventName, counted: true, analyticsValue: null, hakkenValue: 20, lastThirtyDays: 3, keyEvent: true, perVisit: false, ...change });
const statusOf = (change: Record<string, unknown>) => ({ ...STATUS, connection: { ...STATUS.connection, ...change } }) as unknown as AnalyticsStatus;

describe("an event's own page says what's worth knowing about it", () => {
  // STATUS's figures end on 26 September 2026: the test runs the day after, whatever the calendar says.
  beforeEach(() => useScreenDay("2026-09-27"));
  afterEach(() => vi.useRealTimers());

  it("names the event that counts the same thing, on either of the two", () => {
    const status = statusOf({ events: [event("form_submission"), event("contact")], copies: [{ eventName: "form_submission", of: "contact" }] });
    render(<><Note status={status} event="contact" /><Note status={status} event="form_submission" /></>);
    screen.getByText("Same as Form sent");
    screen.getByText("Same as Contact");
  });

  it("says one that's really link clicks isn't an enquiry, and one Google doesn't mark as a key event", () => {
    const status = statusOf({ events: [event("form_submission"), event("contact_link_click", { keyEvent: false })], copies: [{ eventName: "form_submission", of: "click" }] });
    render(<><Note status={status} event="form_submission" /><Note status={status} event="contact_link_click" /></>);
    screen.getByText("Same as Clicked a link to another website, so it isn't an enquiry");
    screen.getByText("Not a key event, but it can still count");
  });

  it("says nothing of an event with nothing worth knowing, or one the website doesn't hold", () => {
    const status = statusOf({ events: [event("generate_lead")], copies: [] });
    render(<><Note status={status} event="generate_lead" /><Note status={status} event="purchase" /></>);
    screen.getAllByText("nothing");
  });
});
