import { cn } from "@shared/lib";
import type { TracingStatus } from "../model/types";

export interface TracingStatusBadgeProps {
  status: TracingStatus;
  queuePosition?: number | null;
  queueTotal?: number | null;
  errorTitle?: string | null;
  className?: string;
}

const STATUS_LABELS: Record<TracingStatus, string> = {
  done: "Готово",
  run: "В процессе",
  queued: "В очереди",
  error: "Ошибка",
};

export function TracingStatusBadge({
  status,
  queuePosition,
  queueTotal,
  errorTitle,
  className,
}: TracingStatusBadgeProps) {
  let label = STATUS_LABELS[status];
  if (
    status === "queued" &&
    queuePosition !== null &&
    queuePosition !== undefined &&
    queueTotal !== null &&
    queueTotal !== undefined
  ) {
    label = `В очереди ${queuePosition}/${queueTotal}`;
  }

  return (
    <span
      className={cn("va-badge", `va-badge--${status}`, className)}
      title={status === "error" && errorTitle ? errorTitle : undefined}
    >
      {label}
    </span>
  );
}
