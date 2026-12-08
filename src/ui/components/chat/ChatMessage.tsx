"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { PencilLine, Sparkles } from "lucide-react";
import type { Doc } from "@/convex/_generated/dataModel";
import { useTranslations } from "next-intl";
import { HakkenMarkdown } from "./HakkenMarkdown";
import { formatTime } from "@/src/lib/dates";
import { STREAM_STALLED_MESSAGE } from "@/convex/streamingService";
import { useStreamPresentation } from "@/src/hooks/useStreamPresentation";
import { useSmoothStreamText } from "@/src/hooks/useSmoothStreamText";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import { MessageFeedbackControls } from "./MessageFeedbackControls";
import { AnswerEvidence } from "./AnswerEvidence";
import { PhotoActionChip } from "./PhotoActionChip";
import { LookedUpLine } from "./LookedUpLine";
import { TaskProposal } from "./TaskProposal";
import { AnswerChart } from "./AnswerChart";
import { splitAtChart } from "@/convex/utils/assistantCharts";
import type { Lookup } from "@/convex/utils/assistantLookups";

/**
 * What this component reads off a message, and nothing more.
 *
 * It used to ask for a whole `Doc<"messages">`, which meant the thread queries
 * had to hand out token counts, the answering model and the runtime's evidence
 * JSON to satisfy a type — including to anonymous widget readers. The admin
 * chat logs still pass whole rows and satisfy this structurally.
 */
export type ChatMessageView = Pick<
  Doc<"messages">,
  "_id" | "threadId" | "role" | "content" | "createdAt"
> &
  Partial<
    Pick<Doc<"messages">, "systemKey" | "photoActionProposal" | "photoActionTaskId" | "isStreaming" | "streamStartedAt" | "streamUpdatedAt" | "taskProposal" | "chart" | "correction">
  > & { imageAttachments?: Array<{ url: string }>; lookedUp?: Lookup[] };

interface ChatMessageProps {
  // The list query attaches viewable URLs for image attachments; older
  // callers pass plain rows and simply render no thumbnails.
  message: ChatMessageView;
  /**
   * Who asked, for a reader who is not the asker. The admin chat logs read
   * other people's conversations — sometimes an anonymous website visitor's —
   * where "You asked" would be a plain lie.
   */
  askedByLabel?: string;
  /**
   * A finished conversation being read back rather than a live one. Nothing
   * types itself out, nothing can be rated and no proposed action can be
   * confirmed: an admin marking an answer wrong would be indistinguishable
   * from the customer doing it.
   */
  isReadOnly?: boolean;
  /**
   * Extra detail belonging to the answer, set just above its timestamp. The
   * admin chat logs put the memories behind a reply here — they can read those
   * straight off the row, without the query that serves the full workings.
   */
  footer?: ReactNode;
}

/**
 * A turn of the conversation, set as a document rather than as bubbles.
 *
 * What you asked becomes a small labelled heading — the thing the answer
 * belongs to — and the answer sits against a hairline margin at a
 * comfortable reading width. Long replies used to run the full width of a
 * large monitor, which makes the eye travel a long way back for every line.
 */
export default function ChatMessage({
  message,
  askedByLabel,
  isReadOnly = false,
  footer,
}: ChatMessageProps) {
  const isAssistant = message.role === "assistant";
  const t = useTranslations("ai.assistant");
  const settings = useSystemSettings();

  // A reply whose run was killed outright cannot mark itself finished, so a
  // caret would blink against an answer that is never coming.
  const presentation = useStreamPresentation(message);

  // The database receives the reply in throttled lumps by design; the reveal
  // types those lumps out at a readable pace.
  const reveal = useSmoothStreamText({
    content: message.content,
    isStreaming: !isReadOnly && presentation === "streaming",
  });
  // An abandoned reply must never blink a caret, even if the reveal had not
  // finished typing out what did arrive before the run died.
  const isStreaming =
    !isReadOnly
    && presentation !== "stalled"
    && (presentation === "streaming" || (isAssistant && reveal.isRevealing));
  const words = splitAtChart(reveal.text);

  if (!isAssistant) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="flex flex-col gap-1 mb-6"
      >
        <span className="text-[9px] font-medium uppercase tracking-[0.2em] text-muted">
          {askedByLabel ?? t("you")}
        </span>
        <p className="text-[15px] leading-snug tracking-[-0.01em] text-foreground whitespace-pre-wrap">
          {message.content}
        </p>
        {message.imageAttachments && message.imageAttachments.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-2">
            {message.imageAttachments.map((image, index) => (
              // Tap opens the full photo; the thread shows a bounded
              // thumbnail so one large photo cannot swallow the page.
              <a key={index} href={image.url} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element -- Convex storage URLs are signed and external; next/image adds nothing here */}
                <img
                  src={image.url}
                  alt={t("attachedPhoto")}
                  loading="lazy"
                  decoding="async"
                  className="max-h-48 max-w-[16rem] rounded-[10px] border border-border-dim object-cover"
                />
              </a>
            ))}
          </div>
        )}
        {/* Whatever the caller pins under the message — for a question, the
            Decisions that judged it (decisions-typesafe-plan.md, Phase E). */}
        {footer}
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="flex flex-col gap-2.5 mb-9"
    >
      <div className="flex items-center gap-2">
        <span className="w-[15px] h-[15px] rounded-[4px] bg-brand flex items-center justify-center flex-shrink-0">
          <Sparkles className="w-2.5 h-2.5 text-on-brand" />
        </span>
        <span className="text-[9px] font-medium uppercase tracking-[0.2em] text-muted">
          {settings.platformName}
        </span>
      </div>

      {/* Held to a reading measure. Tables and code inside the markdown break
          out to the full column on their own, and so does a grid chart, whose
          squares need the room (ask-hakken-every-chart-plan-2026-10-31.md). */}
      <div className="text-[14px] leading-[1.75] text-foreground/90">
        {/* The chart goes where the answer put its mark, or after its words;
            the mark itself is never shown (hakken-tasks-plan.md, item 2.1). */}
        <div className="max-w-[34rem]"><HakkenMarkdown content={words.before} /></div>
        {!isStreaming && message.chart ? (
          <div className={message.chart.look === "analyticsGroups" && message.chart.kind === "grid" ? undefined : "max-w-[34rem]"}>
            <AnswerChart chart={message.chart} />
          </div>
        ) : null}
        {words.after ? <div className="max-w-[34rem]"><HakkenMarkdown content={words.after} /></div> : null}
        {isStreaming && (
          <span
            aria-label={t("stillWriting")}
            role="status"
            className="inline-block w-[2px] h-[1.1em] -mb-[0.15em] ml-[2px] bg-brand animate-pulse"
          />
        )}
        {presentation === "stalled" && (
          <p className="mt-2 text-[12px] text-amber-500/90">{STREAM_STALLED_MESSAGE}</p>
        )}
      </div>

      {/* A change it proposed — a new alert, or pausing, resuming or deleting
          one — waiting for the reader's tap (hakken-tasks-plan.md, item 1.2). */}
      {!isStreaming && message.taskProposal && (
        <div className="max-w-[34rem]">
          <TaskProposal messageId={message._id} proposal={message.taskProposal} isReadOnly={isReadOnly} />
        </div>
      )}

      {/* What it looked up, each a link to the screen the figures came from
          (assistant-foundation-plan.md, item 7). Once the reply has finished. */}
      {!isStreaming && <LookedUpLine lookups={message.lookedUp} />}

      {/* Put right once it was on screen (ask-hakken-one-team-plan-2026-12-08.md, A5), so a reader who saw the
          first figure knows it changed. Plain grey words, as the line above. */}
      {!isStreaming && message.correction && (
        <p className="flex items-center gap-1.5 text-[11px] text-muted">
          <PencilLine aria-hidden className="h-3 w-3 flex-shrink-0" />
          <span>{t(message.correction === "FIGURE" ? "corrected.figure" : "corrected.words")}</span>
        </p>
      )}

      {/* The follow-up the model read out of an attached photo, waiting for
          the confirming tap. Only once the reply has finished writing. */}
      {!isReadOnly && !isStreaming && presentation !== "stalled" && message.photoActionProposal && (
        <PhotoActionChip
          message={message}
          labels={{
            heading: t("photoAction.heading"),
            why: t("photoAction.why"),
            confirm: t("photoAction.confirm"),
            filing: t("photoAction.filing"),
            filed: t("photoAction.filed"),
            failed: t("photoAction.failed"),
          }}
        />
      )}

      {/* Rating only once the reply has finished writing itself, and never on
          platform notices — a quota message is not an answer. */}
      {!isStreaming && presentation !== "stalled" && !message.systemKey && (
        <>
          {!isReadOnly && <MessageFeedbackControls message={message} />}
          <AnswerEvidence messageId={message._id} />
        </>
      )}

      {footer}

      {!isStreaming && (
        <span className="text-[10px] font-mono uppercase tracking-widest text-muted/60">
          {formatTime(message.createdAt, { locale: [], options: { hour: "2-digit", minute: "2-digit" } })}
        </span>
      )}
    </motion.div>
  );
}
