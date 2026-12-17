"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";

/**
 * A link to a whole list or another page, written as words and an arrow: "Manage plans →". It sits at the right end of
 * a `SectionBar`, across from the section's name. Admin wrote this by hand 14 times in 9 files, each a little
 * different (docs/design-system/components/ArrowLink, agreed 17 December 2026).
 *
 * White words at weight 500, then a cream arrow. No underline and no box.
 */
export function ArrowLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      data-part="arrow-link"
      href={href}
      className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium text-foreground transition-colors hover:text-brand"
    >
      {children}
      <ArrowRight className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
    </Link>
  );
}
