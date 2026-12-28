import { cn } from "@shared/lib";
import type { AnalysisType } from "../model/types";

export interface AnalysisTypeBadgeProps {
  type: AnalysisType;
  className?: string;
}

const TYPE_LABELS: Record<AnalysisType, string> = {
  traffic: "Трафик",
  speed: "Скорость",
};

export function AnalysisTypeBadge({ type, className }: AnalysisTypeBadgeProps) {
  return (
    <span
      className={cn(
        "va-badge",
        type === "traffic" ? "va-badge--accent" : "va-badge--neutral",
        className,
      )}
    >
      {TYPE_LABELS[type]}
    </span>
  );
}
