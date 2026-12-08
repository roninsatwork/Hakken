import React, { type ReactElement } from "react";
import { render as renderBare, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Doc } from "@/convex/_generated/dataModel";
import { ToastProvider } from "@/src/context/ToastContext";
import ChatMessage from "./ChatMessage";
import { STREAM_STALLED_MESSAGE } from "@/convex/streamingService";

// A finished reply carries the rating row, which reports failures through the
// house action runner and so reads the toast context the root layout supplies.
const render = (ui: ReactElement) => renderBare(ui, { wrapper: ToastProvider });

const useQueryMock = vi.fn();

vi.mock("convex/react", () => ({
  useQuery: (...args: unknown[]) => useQueryMock(...args),
  useMutation: () => vi.fn(),
}));

vi.mock("@/convex/_generated/api", () => ({
  api: {
    users: { getMe: "getMe" },
    messageFeedback: {
      getMineForThread: "getMineForThread",
      upsertForMessage: "upsertForMessage",
    },
    // The rating row now also offers "Save this".
    knowledge: {
      saveAnswerToKnowledge: "saveAnswerToKnowledge",
    },
    // And every answer can show its own workings.
    messageEvidence: {
      getForMessage: "getForMessage",
    },
  },
}));

vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  motion: new Proxy(
    {},
    {
      get: (_target, tag: string) => {
        const MotionComponent = React.forwardRef<HTMLElement, React.HTMLAttributes<HTMLElement>>(({ children, ...props }, ref) =>
          React.createElement(tag, { ...props, ref }, children)
        );
        MotionComponent.displayName = `MotionMock(${tag})`;
        return MotionComponent;
      },
    }
  ),
}));

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => {
    if (key === "you") return "You asked";
    if (key === "stillWriting") return "Still writing";
    if (key === "attachedPhoto") return "Attached photo";
    return key;
  },
}));

vi.mock("@/src/context/SystemSettingsContext", () => ({
  useSystemSettings: () => ({ platformName: "Hakken" }),
}));

// The chart under an answer has its own tests; here, only where it goes.
vi.mock("./AnswerChart", () => ({ AnswerChart: () => <figure>The chart</figure> }));

vi.mock("next/image", () => ({
  default: ({ unoptimized, alt, ...props }: React.ImgHTMLAttributes<HTMLImageElement> & { unoptimized?: boolean }) => {
    void unoptimized;
    return React.createElement("img", { ...props, alt: alt ?? "" });
  },
}));

const baseMessage = {
  _id: "message1",
  _creationTime: 1,
  threadId: "thread1",
  createdAt: new Date("2026-06-01T09:30:00.000Z").getTime(),
} as Partial<Doc<"messages">>;

describe("chat status components", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders assistant markdown messages with assistant styling", () => {
    useQueryMock.mockReturnValue(null);

    render(<ChatMessage message={{ ...baseMessage, role: "assistant", content: "**Done**" } as Doc<"messages">} />);

    expect(screen.getByText("Done")).toBeInTheDocument();
    expect(screen.getByText(/\d{2}:\d{2}/)).toBeInTheDocument();
  });

  it("draws an answer's chart where the answer put its mark, never showing the mark", () => {
    useQueryMock.mockReturnValue(null);
    const chart = { look: "searchConsoleDays", measure: "visitors", website: "example.co.uk", from: "2026-09-01", to: "2026-09-30", beforeFrom: "2026-08-01", beforeTo: "2026-08-31", points: [{ day: "2026-09-01", value: 1 }], link: "/x" };

    const { container } = render(
      <ChatMessage message={{ ...baseMessage, role: "assistant", content: "September was good.\n\n{{chart}}\n\nWant me to keep an eye on it?", chart } as Doc<"messages">} />
    );

    const order = Array.from(container.querySelectorAll("p, figure")).map((element) => element.textContent);
    expect(order.slice(0, 3)).toEqual(["September was good.", "The chart", "Want me to keep an eye on it?"]);
    expect(container.textContent).not.toContain("{{chart}}");
  });

  it("says under an answer the Editor put right that it was put right, and nothing under one it didn't", () => {
    // ask-hakken-one-team-plan-2026-12-08.md, A5: a reader who saw the first figure knows it changed.
    useQueryMock.mockReturnValue(null);
    const { rerender } = render(<ChatMessage message={{ ...baseMessage, role: "assistant", content: "You got 1,234 clicks.", correction: "FIGURE" } as Doc<"messages">} />);
    expect(screen.getByText("corrected.figure")).toBeInTheDocument();

    rerender(<ChatMessage message={{ ...baseMessage, role: "assistant", content: "You got 1,234 clicks.", correction: "WORDS" } as Doc<"messages">} />);
    expect(screen.getByText("corrected.words")).toBeInTheDocument();

    rerender(<ChatMessage message={{ ...baseMessage, role: "assistant", content: "You got 1,234 clicks." } as Doc<"messages">} />);
    expect(screen.queryByText(/^corrected\./)).toBeNull();
  });

  it("renders a user message as a labelled heading, not an avatared bubble", () => {
    useQueryMock.mockReturnValue({ image: "/user.png", name: "Ada" });

    const { container } = render(
      <ChatMessage message={{ ...baseMessage, role: "user", content: "Hello there" } as Doc<"messages">} />
    );

    expect(screen.getByText("Hello there")).toBeInTheDocument();
    expect(screen.getByText("You asked")).toBeInTheDocument();
    // The question is the heading its answer belongs to, so it carries no
    // avatar of its own.
    expect(container.querySelector("img")).toBeNull();
  });

  it("defers offscreen user photo thumbnails until the browser needs them", () => {
    useQueryMock.mockReturnValue(null);

    render(
      <ChatMessage
        message={{
          ...baseMessage,
          role: "user",
          content: "Here is the damage",
          imageAttachments: [{ url: "https://example.com/photo.jpg" }],
        } as Doc<"messages">}
      />
    );

    const photo = screen.getByAltText("Attached photo");
    expect(photo).toHaveAttribute("loading", "lazy");
    expect(photo).toHaveAttribute("decoding", "async");
  });

  it("names the asker instead of saying \"you\" when a log is read back", () => {
    useQueryMock.mockReturnValue(null);

    render(
      <ChatMessage
        message={{ ...baseMessage, role: "user", content: "Tell me about Brian" } as Doc<"messages">}
        askedByLabel="Ada Lovelace"
        isReadOnly
      />
    );

    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    expect(screen.queryByText("You asked")).toBeNull();
  });

  it("withholds the rating controls from a log, and keeps the workings", () => {
    useQueryMock.mockReturnValue(null);

    render(
      <ChatMessage
        message={{ ...baseMessage, role: "assistant", content: "Brian is a customer." } as Doc<"messages">}
        isReadOnly
      />
    );

    // An admin marking somebody else's answer wrong would be indistinguishable
    // from the customer doing it, so the buttons are simply not there.
    expect(screen.queryByText("Helpful")).toBeNull();
    expect(screen.queryByText("Not right")).toBeNull();
    // Reading why an answer was given stays available.
    expect(screen.getByText("why")).toBeInTheDocument();
  });

  it("sets a caller's own detail with the answer it belongs to", () => {
    useQueryMock.mockReturnValue(null);

    render(
      <ChatMessage
        message={{ ...baseMessage, role: "assistant", content: "Answer" } as Doc<"messages">}
        isReadOnly
        footer={<span>Memories used</span>}
      />
    );

    expect(screen.getByText("Memories used")).toBeInTheDocument();
  });

  describe("streamed replies", () => {
    it("shows a caret while the reply is still being written", () => {
      useQueryMock.mockReturnValue(null);

      render(
        <ChatMessage
          message={{
            ...baseMessage,
            role: "assistant",
            content: "Refunds are process",
            isStreaming: true,
            streamStartedAt: Date.now(),
          } as Doc<"messages">}
        />
      );

      expect(screen.getByLabelText("Still writing")).toBeInTheDocument();
      // A timestamp beside a half-written reply reads as though it is finished.
      expect(screen.queryByText(/\d{2}:\d{2}/)).not.toBeInTheDocument();
    });

    it("shows no caret once the reply is finished", () => {
      useQueryMock.mockReturnValue(null);

      render(
        <ChatMessage
          message={{
            ...baseMessage,
            role: "assistant",
            content: "Refunds are processed within 14 days.",
            isStreaming: false,
            streamStartedAt: Date.now(),
          } as Doc<"messages">}
        />
      );

      expect(screen.queryByLabelText("Still writing")).not.toBeInTheDocument();
    });

    it("says so when a reply was abandoned rather than blinking forever", async () => {
      // A run killed outright cannot mark its own reply finished, so without
      // this the reader watches a caret against an answer never coming.
      useQueryMock.mockReturnValue(null);

      render(
        <ChatMessage
          message={{
            ...baseMessage,
            role: "assistant",
            content: "Refunds are process",
            isStreaming: true,
            streamStartedAt: Date.now() - (11 * 60 * 1000),
          } as Doc<"messages">}
        />
      );

      // Staleness is resolved on a tick rather than during render, so the
      // caret is briefly present before the component settles.
      await waitFor(() => {
        expect(screen.getByText(STREAM_STALLED_MESSAGE)).toBeInTheDocument();
      });
      expect(screen.queryByLabelText("Still writing")).not.toBeInTheDocument();
    });
  });
});
