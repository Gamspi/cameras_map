import { cn } from "@shared/lib";
import type { AnalysisStatus } from "../model/types";

export interface AnalysisStatusBadgeProps {
  status: AnalysisStatus;
  errorTitle?: string | null;
  className?: string;
}

const STATUS_LABELS: Record<AnalysisStatus, string> = {
  done: "Готово",
  run: "В процессе",
  queued: "В очереди",
  error: "Ошибка",
};

export function AnalysisStatusBadge({
  status,
  errorTitle,
  className,
}: AnalysisStatusBadgeProps) {
  return (
    <span
      className={cn("va-badge", `va-badge--${status}`, className)}
      title={status === "error" && errorTitle ? errorTitle : undefined}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
