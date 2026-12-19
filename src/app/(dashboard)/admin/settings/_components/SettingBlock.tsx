import type { ReactNode } from "react";
import { CompactList } from "@/src/ui/components/screens/CompactList";
import { SettingsCard } from "@/src/ui/components/screens/SettingsCard";

type SettingBlockProps = {
  title: string;
  sub: string;
  children: ReactNode;
};

/**
 * A System Settings section: the kit's settings bar, one line on what it holds, then its rows. It was a rounded,
 * see-through card with a glow (the new look, docs/design-system/components/SettingsCard, 17 December 2026).
 */
export function SettingBlock({ title, sub, children }: SettingBlockProps) {
  return (
    <SettingsCard title={title}>
      <p className="-mt-2.5 text-[13px] text-secondary">{sub}</p>
      <div className="w-full">
        {children}
      </div>
    </SettingsCard>
  );
}

type ColorInputProps = {
  label: string;
  /** One plain sentence saying where in the app this colour is used. */
  sub?: string;
  value: string;
  onChange: (value: string) => void;
  /** The shipped default; when given, a reset control restores it. */
  defaultValue?: string;
  /**
   * Allow transparency. The CSS defaults for borders and hover are
   * translucent, and a bare colour swatch can only write opaque hex — which
   * silently flattened the look the moment either row was touched. With
   * alpha on, the value is stored as 8-digit hex (#RRGGBBAA).
   */
  alpha?: boolean;
  resetLabel?: string;
};

function splitAlphaHex(value: string): { rgb: string; alphaPercent: number } {
  const match = /^#([0-9a-fA-F]{6})([0-9a-fA-F]{2})?$/.exec(value || "");
  if (!match) return { rgb: value || "#000000", alphaPercent: 100 };
  const alphaByte = match[2] ? parseInt(match[2], 16) : 255;
  return { rgb: `#${match[1]}`, alphaPercent: Math.round((alphaByte / 255) * 100) };
}

function composeAlphaHex(rgb: string, alphaPercent: number): string {
  if (alphaPercent >= 100) return rgb.toUpperCase();
  const clamped = Math.max(0, Math.min(100, alphaPercent));
  const byte = Math.round((clamped / 100) * 255).toString(16).padStart(2, "0");
  return `${rgb.toUpperCase()}${byte.toUpperCase()}`;
}

export function ColorInput({ label, sub, value, onChange, defaultValue, alpha, resetLabel }: ColorInputProps) {
  const { rgb, alphaPercent } = splitAlphaHex(value);
  const displayValue = value ? value.toUpperCase() : "";

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex flex-col min-w-0 py-1">
        <span className="text-[13px] text-foreground">{label}</span>
        {sub ? <span className="text-[12px] text-secondary leading-snug mt-0.5">{sub}</span> : null}
      </div>
      <div className="flex items-center gap-3 pr-2 flex-shrink-0">
        {defaultValue && value && value.toUpperCase() !== defaultValue.toUpperCase() ? (
          // Stays raw: a dotted-underline text link drawn as a button — matches no variant.
          <button
            type="button"
            onClick={() => onChange(defaultValue.toUpperCase())}
            className="text-[12px] text-muted hover:text-foreground transition-colors underline decoration-dotted underline-offset-2"
          >
            {resetLabel ?? "Reset"}
          </button>
        ) : null}
        {alpha ? (
          /* Left hand-written on purpose, and frozen with that reason: this sits
             inside a sentence — a number, then a per-cent sign — and already
             carries a name. The house field stacks a label above a full-width
             box, which would break one line into three. Same call as the money
             view's two boxes. */
          <label className="flex items-center gap-1 text-[12px] font-mono text-muted">
            <input
              type="number"
              min={0}
              max={100}
              value={alphaPercent}
              onChange={(event) => onChange(composeAlphaHex(rgb, Number(event.target.value)))}
              className="w-[52px] bg-transparent border border-line-control px-1.5 py-0.5 text-right text-foreground outline-none focus:border-brand"
              aria-label={`${label} opacity`}
            />
            %
          </label>
        ) : null}
        <span className="text-[13px] font-mono text-foreground uppercase">{displayValue}</span>
        <label className="cursor-pointer relative flex items-center justify-center">
          <input
            type="color"
            value={rgb}
            onChange={(event) => onChange(
              alpha ? composeAlphaHex(event.target.value, alphaPercent) : event.target.value.toUpperCase()
            )}
            className="w-8 h-8 cursor-pointer opacity-0 absolute inset-0 z-10"
          />
          <div
            className="w-8 h-8 border border-line-control pointer-events-none"
            style={{ backgroundColor: value ? value : "transparent" }}
          />
        </label>
      </div>
    </div>
  );
}

/**
 * A group of colour rows: the kit's divided list, one `ColorInput` a row.
 * The list draws the lines between rows, so a colour row never draws its own.
 */
export function ColorList({ rows }: { rows: Array<{ key: string; colour: ColorInputProps }> }) {
  return (
    <CompactList
      framed
      density="tight"
      rows={rows}
      rowKey={(row) => row.key}
      empty={null}
      columns={[{ key: "colour", cell: (row) => <ColorInput {...row.colour} /> }]}
    />
  );
}
