"use client";

import { motion } from "framer-motion";
import { LucideIcon, SearchX } from "lucide-react";

interface HakkenEmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export default function HakkenEmptyState({
  icon: Icon = SearchX,
  title,
  description,
  action
}: HakkenEmptyStateProps) {
  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center py-16 px-6 text-center w-full"
    >
      {/* The new look (docs/design-system/components/EmptyState, agreed 17 December 2026): a grey icon with no box of its
          own, a short title, then one line on what will fill it. */}
      <Icon className="mb-3 h-[22px] w-[22px] text-muted" strokeWidth={1.75} aria-hidden="true" />
      <h3 className="text-[15px] font-semibold text-foreground mb-1.5">{title}</h3>
      <p className="text-[13px] text-secondary max-w-md leading-relaxed mb-4">{description}</p>
      
      {action && (
        <div className="mt-2">
          {action}
        </div>
      )}
    </motion.div>
  );
}
