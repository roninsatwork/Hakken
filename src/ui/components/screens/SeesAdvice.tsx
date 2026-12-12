"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { SeesAdvice as Advice } from "@/convex/utils/sees/advice";
import { Button } from "./Button";
import { Notice } from "./Notice";
import { StepList } from "./StepList";

/** The panel's heading over the advice: What to do, What the page needs, What to change, a reply you can post, or what a story means for you. */
export const adviceTitleKey = (advice: Advice) =>
  advice.kind === "STEPS" ? "whatToDo" : advice.kind === "REPLY" ? "reply" : advice.kind === "MEANING" ? "meaning" : advice.status === "IMPROVE" ? "change" : "needs";

/**
 * Advice the eye wrote when it was pressed, in its panel (advice-in-ask-hakken-2026-12-12.md; Anthony, 12 December 2026:
 * "Just remove them from the all the pages and wire into the eye"). What to do for a key topic or the whole website: where
 * you stand, then the steps, each opening its paragraphs, as Topics Compared showed them. What a page to write needs, or
 * what to change on a page to improve, as Topical Maps showed them. The reply to one of your reviews, to copy, as the
 * review's page showed it. What a Reading room story means for your website, in a few short paragraphs, as the story's
 * page showed it for everyone. `linked` opens the pages the words name.
 */
export function SeesAdvice({ advice, linked = (text) => text }: { advice: Advice; linked?: (text: string) => ReactNode }) {
  const t = useTranslations("ui.hakkenSees.advice");
  if (advice.kind === "STEPS") {
    return (
      <div data-part="sees-advice" className="flex flex-col gap-3">
        {advice.stand.length ? (
          <div data-part="stand" className="flex flex-col gap-3 text-[13px] leading-[1.6] text-foreground/80">
            {advice.stand.map((line, at) => <p key={at}>{linked(line)}</p>)}
          </div>
        ) : null}
        <StepList steps={advice.steps.map((step) => {
          const heading = linked(step.title);
          return { title: step.title, ...(typeof heading === "string" ? {} : { heading }), body: step.paragraphs.map(linked) };
        })} />
      </div>
    );
  }
  if (advice.kind === "REPLY") return <Reply text={advice.text} />;
  if (advice.kind === "MEANING") {
    return (
      <div data-part="sees-advice" className="flex flex-col gap-3 text-[13px] leading-[1.6] text-foreground/80">
        {advice.paragraphs.map((paragraph, at) => <p key={at}>{linked(paragraph)}</p>)}
      </div>
    );
  }
  const sells = advice.pageKind === "SELLS";
  return (
    <div data-part="sees-advice" className="flex flex-col gap-4">
      {advice.status === "IMPROVE" ? (
        advice.change.length ? <Lines items={advice.change} /> : <p className="text-[13px] text-secondary">{t("changeNone")}</p>
      ) : (
        <>
          {advice.who ? <Part title={t("who")}><p className="text-[13px] leading-[1.6] text-secondary">{advice.who}</p></Part> : null}
          {advice.headings.length ? <Part title={t("headings")}><Lines items={advice.headings} /></Part> : null}
        </>
      )}
      {advice.questions.length ? <Part title={t("questions")}><Lines source items={advice.questions} /></Part> : null}
      {advice.status === "WRITE" && advice.words.length ? <Part title={t("words")}><p className="text-[13px] leading-[1.6] text-secondary">{advice.words.join(", ")}</p></Part> : null}
      {advice.status === "WRITE" && sells && advice.proof.length ? <Part title={t("proof")}><Lines items={advice.proof} /></Part> : null}
    </div>
  );
}

function Reply({ text }: { text: string }) {
  const t = useTranslations("ui.hakkenSees.advice");
  const [copied, setCopied] = useState(false);
  return (
    <div data-part="sees-advice" className="flex flex-col gap-3">
      <p className="text-[13px] leading-[1.6] text-secondary">{t("replyHint")}</p>
      <Notice
        action={(
          <Button
            variant="quiet"
            onClick={() => {
              void navigator.clipboard?.writeText(text);
              setCopied(true);
            }}
          >
            {copied ? t("copied") : t("copy")}
          </Button>
        )}
      >
        {text}
      </Notice>
    </div>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[13px] font-medium text-foreground">{title}</span>
      {children}
    </div>
  );
}

/** Numbered lines. `source` marks words written by Google, shown as written. */
function Lines({ items, source = false }: { items: readonly string[]; source?: boolean }) {
  return (
    <ol className="flex flex-col gap-1" {...(source ? { "data-words": "source" } : {})}>
      {items.map((item, at) => (
        <li key={at} className="flex gap-2 text-[13px] text-secondary">
          <span className="w-4 shrink-0 text-right font-mono text-[12px] text-muted">{at + 1}</span>
          <span className="min-w-0">{item}</span>
        </li>
      ))}
    </ol>
  );
}
