import type { ReactNode } from "react";
import { Figure } from "@/src/ui/components/screens/Figure";

type MetricBlockProps = {
  sub: ReactNode;
  title: string;
  value: ReactNode;
};

/**
 * One of the cost figures, as the kit's `Figure` (docs/design-system/components/Figure): its name in small capitals,
 * the number in JetBrains Mono and a line under it. It was a rounded, blurred card with a glow in its corner
 * (admin-new-look-plan-2026-12-17.md, step 4).
 */
export function MetricBlock({ sub, title, value }: MetricBlockProps) {
  return <Figure label={title} value={value} detail={<span className="text-secondary">{sub}</span>} />;
}
