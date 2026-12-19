import type { ReactNode } from "react";
import { SettingsCard } from "@/src/ui/components/screens/SettingsCard";

type WidgetPanelProps = {
  children: ReactNode;
  description: string;
  title: string;
};

export function WidgetPanel({ children, description, title }: WidgetPanelProps) {
  return (
    // The kit's settings section: its name in a bar between two thin lines, then what it holds, with no box behind it
    // (docs/design-system/components/SettingsCard).
    <SettingsCard title={title} className="gap-6">
      <p className="-mt-3 text-[13px] text-secondary">{description}</p>
      {children}
    </SettingsCard>
  );
}
