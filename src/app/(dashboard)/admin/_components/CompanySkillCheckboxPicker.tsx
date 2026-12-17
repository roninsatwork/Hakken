"use client";

import { Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { LoadMoreFooter } from "@/src/ui/components/screens/Table";
import { Checkbox } from "@/src/ui/components/screens/Checkbox";

type CompanySkill = Doc<"companySkills">;

type PaginatedSkillStatus = "LoadingFirstPage" | "CanLoadMore" | "LoadingMore" | "Exhausted";

type CompanySkillCheckboxPickerProps = {
  skills: CompanySkill[];
  selectedSkillIds: Array<Id<"companySkills">>;
  status: PaginatedSkillStatus;
  emptyMessage: string;
  onToggleSkill: (skillId: Id<"companySkills">) => void;
  onLoadMore: () => void;
};

export function CompanySkillCheckboxPicker({
  skills,
  selectedSkillIds,
  status,
  emptyMessage,
  onToggleSkill,
  onLoadMore,
}: CompanySkillCheckboxPickerProps) {
  const t = useTranslations("admin.skillPicker");
  return (
    <div className="overflow-hidden border border-line">
      {status === "LoadingFirstPage" ? (
        <div className="px-4 py-10 text-center">
          <Loader2 className="mx-auto h-5 w-5 animate-spin text-brand" />
        </div>
      ) : skills.length === 0 ? (
        <div className="px-4 py-8 text-center text-[13px] text-secondary">
          {emptyMessage}
        </div>
      ) : (
        <div className="divide-y divide-line-faint">
          {skills.map((skill) => {
            const isSelected = selectedSkillIds.includes(skill._id);
            return (
              // The kit's tick box, named by the skill. What the skill is sits under it, in line with the name.
              <div key={skill._id} className="flex flex-col gap-1 px-4 py-3 transition-colors hover:bg-hover">
                <span className="flex flex-wrap items-center gap-2">
                  <Checkbox
                    label={skill.name}
                    checked={isSelected}
                    onChange={() => onToggleSkill(skill._id)}
                    className="font-semibold"
                  />
                  <span className="text-[12px] text-muted">{skill.category}</span>
                  <span className="text-[12px] text-muted">{t("risk", { level: skill.riskLevel.toLowerCase() })}</span>
                </span>
                <span className="block pl-[26px] line-clamp-2 text-[12px] text-secondary">{skill.description || t("noDescription")}</span>
              </div>
            );
          })}
        </div>
      )}
      <LoadMoreFooter
        visibleCount={skills.length}
        canLoadMore={status === "CanLoadMore"}
        isLoading={status === "LoadingMore"}
        onLoadMore={onLoadMore}
      />
    </div>
  );
}
