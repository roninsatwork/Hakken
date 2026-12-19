"use client";

import { useId, useState } from "react";
import type { ReactNode } from "react";
import { CheckCircle2, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/src/ui/components/screens/Button";
import { CompactList } from "@/src/ui/components/screens/CompactList";
import { Field } from "@/src/ui/components/screens/Field";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldLabel } from "@/src/ui/components/screens/SettingsCard";
import {
  addTargetedTime,
  formatUtcPreview,
  getPrimaryScheduleTime,
  normalizeTimes,
  removeTargetedTime,
  type ScheduleCadence,
  type ScheduleDraft,
  type ScheduleTargetKind,
} from "@/src/app/(dashboard)/admin/_lib/scheduleConfig";

type ScheduleBuilderProps = {
  draft: ScheduleDraft;
  onChange: (draft: ScheduleDraft) => void;
  targetKind: ScheduleTargetKind;
};

const cadenceOptions: Array<{ id: ScheduleCadence; labelKey: string }> = [
  { id: "hourly", labelKey: "fields.interval.hourly" },
  { id: "daily", labelKey: "fields.interval.daily" },
  { id: "weekly", labelKey: "fields.interval.weekly" },
  { id: "monthly", labelKey: "fields.interval.monthly" },
];

const dayOptions = [
  { value: 1, labelKey: "fields.interval.days.monday" },
  { value: 2, labelKey: "fields.interval.days.tuesday" },
  { value: 3, labelKey: "fields.interval.days.wednesday" },
  { value: 4, labelKey: "fields.interval.days.thursday" },
  { value: 5, labelKey: "fields.interval.days.friday" },
  { value: 6, labelKey: "fields.interval.days.saturday" },
  { value: 0, labelKey: "fields.interval.days.sunday" },
];

/** A labelled drop-down: the kit's `Select` under the shared field label, tied to it by id. */
function LabelledSelect(props: {
  children: ReactNode;
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="flex min-w-[220px] flex-col gap-1.5">
      <FieldLabel htmlFor={id}>{props.label}</FieldLabel>
      <Select id={id} aria-label={props.label} value={props.value} onChange={(value) => props.onChange(Number(value))} className="w-full" selectClassName="h-[38px]">
        {props.children}
      </Select>
    </div>
  );
}

function buildSummary(t: ReturnType<typeof useTranslations>, draft: ScheduleDraft, targetKind: ScheduleTargetKind) {
  const target = t(`summary.targets.${targetKind}`);
  const utcTime = formatUtcPreview(getPrimaryScheduleTime(draft));

  if (draft.mode === "targetedTimes") {
    const times = normalizeTimes(draft.timesLocal);
    if (times.length === 0) return t("summary.targetedEmpty", { target });
    return t("summary.targeted", {
      target,
      times: times.join(", "),
      utcTimes: times.map(formatUtcPreview).join(", "),
    });
  }

  if (draft.cadence === "hourly") {
    return t("summary.hourly", {
      target,
      hours: draft.everyHours,
      localTime: draft.startTimeLocal,
      utcTime,
    });
  }

  if (draft.cadence === "weekly") {
    return t("summary.weekly", {
      target,
      day: t(dayOptions.find((day) => day.value === draft.dayOfWeek)?.labelKey ?? "fields.interval.days.monday"),
      localTime: draft.timeLocal,
      utcTime,
    });
  }

  if (draft.cadence === "monthly") {
    return t("summary.monthly", {
      target,
      day: String(draft.dayOfMonth),
      localTime: draft.timeLocal,
      utcTime,
    });
  }

  return t("summary.daily", {
    target,
    localTime: draft.timeLocal,
    utcTime,
  });
}

export default function ScheduleBuilder({ draft, onChange, targetKind }: ScheduleBuilderProps) {
  const t = useTranslations("admin.workflows.schedules.editor");
  const [pendingTime, setPendingTime] = useState("09:00");
  const selectedTime = getPrimaryScheduleTime(draft);
  const selectedUtcTime = formatUtcPreview(selectedTime);

  const update = (updates: Partial<ScheduleDraft>) => onChange({ ...draft, ...updates });

  return (
    <section className="flex flex-col gap-8">
      {/* A drop-down, not a pair of cards to press (AGENTS.md, "No view switches": never a choice on a form). */}
      <div className="flex max-w-[420px] flex-col gap-1.5">
        <FieldLabel htmlFor="schedule-mode">{t("scheduleMode.label")}</FieldLabel>
        <Select
          id="schedule-mode"
          aria-label={t("scheduleMode.label")}
          value={draft.mode}
          onChange={(next) => update({ mode: next as ScheduleDraft["mode"] })}
          className="w-full"
          selectClassName="h-[38px]"
        >
          <option value="recurring">{t("scheduleMode.recurring.title")}</option>
          <option value="targetedTimes">{t("scheduleMode.targeted.title")}</option>
        </Select>
        <p className="text-[12.5px] leading-relaxed text-secondary">
          {draft.mode === "recurring" ? t("scheduleMode.recurring.description") : t("scheduleMode.targeted.description")}
        </p>
      </div>

      {draft.mode === "recurring" ? (
        // Lined up by their tops, every label the shared field's: the time's UTC hint below it no longer lifts its box
        // above the switch beside it (Anthony, 2026-10-14: "the time looks off and not centred").
        <div className="flex flex-wrap items-start gap-6">
          <div className="flex min-w-[320px] flex-col gap-1.5">
            <FieldLabel>{t("fields.interval.executionInterval")}</FieldLabel>
            {/* The kit's segmented choice, square, in place of the one drawn here. */}
            <Select
              aria-label={t("fields.interval.executionInterval")}
              value={draft.cadence}
              onChange={(next) => ((cadence) => update({ cadence }))(next as typeof draft.cadence)}
              className="w-full max-w-[320px]"
            >
              {(cadenceOptions.map((option) => ({ value: option.id, label: t(option.labelKey) }))).map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </Select>
          </div>

          {draft.cadence === "hourly" && (
            <LabelledSelect label={t("fields.interval.everyXHours")} value={draft.everyHours} onChange={(everyHours) => update({ everyHours })}>
              {[1, 2, 3, 4, 6, 8, 12, 24].map((hours) => (
                <option key={hours} value={hours}>{t("fields.interval.everyHoursOption", { hours })}</option>
              ))}
            </LabelledSelect>
          )}

          {draft.cadence === "weekly" && (
            <LabelledSelect label={t("fields.interval.dayOfWeek")} value={draft.dayOfWeek} onChange={(dayOfWeek) => update({ dayOfWeek })}>
              {dayOptions.map((day) => (
                <option key={day.value} value={day.value}>{t(day.labelKey)}</option>
              ))}
            </LabelledSelect>
          )}

          {draft.cadence === "monthly" && (
            <LabelledSelect label={t("fields.interval.dayOfMonth")} value={draft.dayOfMonth} onChange={(dayOfMonth) => update({ dayOfMonth })}>
              {Array.from({ length: 31 }, (_, index) => index + 1).map((day) => (
                <option key={day} value={day}>{day}</option>
              ))}
            </LabelledSelect>
          )}

          {/* The UTC reading used to sit on the right of the label row; it is
              the hint under the box now, which is where the shared field puts
              anything that explains the value. */}
          <div className="flex min-w-[220px] flex-col gap-2">
            <Field
              label={draft.cadence === "hourly" ? t("fields.interval.initialStartTime") : t("fields.interval.timeLabel")}
              hint={`${selectedUtcTime} UTC`}
              type="time"
              value={draft.cadence === "hourly" ? draft.startTimeLocal : draft.timeLocal}
              onChange={(event) => draft.cadence === "hourly"
                ? update({ startTimeLocal: event.target.value })
                : update({ timeLocal: event.target.value })}
              className="font-mono"
            />
          </div>
        </div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(280px,540px)_minmax(320px,680px)]">
          <div className="flex flex-wrap items-end gap-4">
            <div className="flex min-w-[220px] flex-col gap-2">
              <Field
                label={t("fields.interval.timeLabel")}
                hint={`${formatUtcPreview(pendingTime)} UTC`}
                type="time"
                value={pendingTime}
                onChange={(event) => setPendingTime(event.target.value)}
                className="font-mono"
              />
            </div>
            <Button
              variant="outline"
              onClick={() => onChange(addTargetedTime(draft, pendingTime))}
            >
              {t("fields.interval.addTime")}
            </Button>
          </div>

          <div className="border border-line p-4">
            <div className="mb-4 text-[11px] font-medium uppercase tracking-[0.08em] text-secondary">{t("fields.interval.configuredTimes")}</div>
            {/* The kit's short list owns the rows, the lines between them and the empty line. */}
            <CompactList
              rows={normalizeTimes(draft.timesLocal)}
              rowKey={(time) => time}
              density="tight"
              empty={t("fields.interval.noConfiguredTimes")}
              columns={[
                {
                  key: "time",
                  cell: (time) => (
                    <span className="flex flex-col gap-1">
                      <span className="font-mono text-[16px] font-bold text-foreground">{time} <span className="font-sans text-[12px] text-muted">{t("fields.interval.localLabel")}</span></span>
                      <span className="font-mono text-[12px] text-muted">{formatUtcPreview(time)} UTC</span>
                    </span>
                  ),
                },
                {
                  key: "remove",
                  align: "right",
                  cell: (time) => (
                    <Button
                      variant="ghost"
                      onClick={() => onChange(removeTargetedTime(draft, time))}
                      className="inline-flex items-center gap-2 px-3 py-2 text-[12px] text-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {t("fields.interval.removeTime")}
                    </Button>
                  ),
                },
              ]}
            />
          </div>
        </div>
      )}

      <div className="flex items-center gap-4 border border-line px-5 py-4 text-[15px] font-semibold text-foreground">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-brand" />
        <span>{buildSummary(t, draft, targetKind)}</span>
      </div>
    </section>
  );
}
