import { cn } from "@shared/lib";
import { Icon, type IconName } from "@shared/ui";
import type { TimeOfDay } from "../model/types";

export interface TimeOfDayBadgeProps {
  timeOfDay: TimeOfDay | null | undefined;
  overlay?: boolean;
  className?: string;
}

const TIME_OF_DAY_META: Record<TimeOfDay, { label: string; icon: IconName }> = {
  morning: { label: "Утро", icon: "morning" },
  day: { label: "День", icon: "day" },
  evening: { label: "Вечер", icon: "evening" },
  night: { label: "Ночь", icon: "night" },
};

export function TimeOfDayBadge({
  timeOfDay,
  overlay = false,
  className,
}: TimeOfDayBadgeProps) {
  if (!timeOfDay) {
    return <span style={{ color: "var(--color-text-muted)" }}>—</span>;
  }

  const meta = TIME_OF_DAY_META[timeOfDay];

  return (
    <span
      className={cn(overlay && "va-video-drawer-pill", className)}
      style={
        overlay
          ? undefined
          : {
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              whiteSpace: "nowrap",
              fontSize: 14,
              lineHeight: "18px",
            }
      }
    >
      <Icon name={meta.icon} size={14} />
      <span>{meta.label}</span>
    </span>
  );
}
