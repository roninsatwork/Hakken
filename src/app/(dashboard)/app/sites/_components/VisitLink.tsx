import { ExternalLink } from "lucide-react";
import type { ReactNode } from "react";
import { buttonClasses } from "@/src/ui/components/screens/Button";

/**
 * A quiet link out to the real thing — a business's Google profile, a
 * website Visibility is describing — in a new tab, beside a screen's title.
 * Business profile's "Open on Google" and the detail screens' "Visit" are it
 * (discovery-detail-and-hakken-sees-plan.md §2); the detail screens' wears the
 * outward arrow, as drawn.
 */
export function VisitLink({ href, icon = false, children }: { href: string; icon?: boolean; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={buttonClasses("quiet", "inline-flex items-center gap-1.5 whitespace-nowrap")}
    >
      {icon ? <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> : null}
      {children}
    </a>
  );
}
