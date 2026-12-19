import { Activity } from "lucide-react";
import { DatesMenu, type DateChoice } from "@/src/ui/components/screens/DatesMenu";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";

type AICostsHeaderProps = {
  dates: DateChoice;
  onDatesChange: (choice: DateChoice) => void;
  subtitle: string;
  title: string;
};

/** Running costs' title, with the kit's Dates menu as every section has (the old Presets picker is gone). */
export function AICostsHeader({ dates, onDatesChange, subtitle, title }: AICostsHeaderProps) {
  return (
    <PageHeader
      icon={<Activity className="w-6 h-6 text-brand" />}
      title={title}
      description={subtitle}
      action={<DatesMenu value={dates} newest={null} onChange={onDatesChange} />}
    />
  );
}
