import type { ReactNode } from "react";
import { cn } from "@shared/lib";

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div className={cn("va-empty-state", className)}>
      {icon}
      <h3 className="va-empty-state-title">{title}</h3>
      {description && <p className="va-empty-state-desc">{description}</p>}
      {action}
    </div>
  );
}
