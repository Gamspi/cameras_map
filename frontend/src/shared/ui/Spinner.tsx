import { cn } from "@shared/lib";

export interface SpinnerProps {
  size?: number;
  className?: string;
  label?: string;
}

export function Spinner({ size = 20, className, label = "Загрузка" }: SpinnerProps) {
  return (
    <span
      role="status"
      aria-label={label}
      className={cn("va-spinner", className)}
      style={{ width: size, height: size }}
    />
  );
}
