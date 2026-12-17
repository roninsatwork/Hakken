"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Copy } from "lucide-react";
import { Button } from "./Button";

/**
 * Raw data shown as it is, such as what an AI call sent and got back, or an audit log's record. Fourteen admin files
 * each drew their own rounded, filled box for it (docs/design-system/components/CodeBlock, agreed 17 December 2026).
 *
 * A thin line round it and nothing behind it, square. A small bar on top with its name in spaced capitals and a Copy
 * button, split off by a line. The data in JetBrains Mono at 12px; long lines wrap rather than scroll sideways.
 *
 * `value` may be words or anything JSON can write: an object is written out with two-space indents.
 */
export function CodeBlock({ label, value, className }: {
  /** The bar's name, such as "Request". */
  label: string;
  value: unknown;
  /** Layout only: a margin or a height cap. */
  className?: string;
}) {
  const t = useTranslations("ui.codeBlock");
  const [copied, setCopied] = useState(false);
  const text = typeof value === "string" ? value : JSON.stringify(value, null, 2) ?? "";

  return (
    <div data-part="code-block" className={`flex flex-col border border-line ${className ?? ""}`.trim()}>
      <div className="flex h-9 shrink-0 items-stretch border-b border-line">
        <span className="flex min-w-0 flex-1 items-center px-3.5 text-[11px] font-medium uppercase tracking-[0.08em] text-secondary">
          <span className="truncate">{label}</span>
        </span>
        <Button
          variant="ghost"
          onClick={() => {
            void navigator.clipboard?.writeText(text).then(() => setCopied(true));
          }}
          aria-label={t("copyLabel", { label })}
          className="flex h-auto min-h-0 items-center gap-1.5 border-0 border-l border-line px-3.5 py-0 text-[12px] font-normal text-secondary hover:bg-transparent hover:text-foreground"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
          {copied ? t("copied") : t("copy")}
        </Button>
      </div>
      <pre className="min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap break-words p-3.5 font-mono text-[12px] leading-relaxed text-foreground custom-scrollbar">
        {text}
      </pre>
    </div>
  );
}
