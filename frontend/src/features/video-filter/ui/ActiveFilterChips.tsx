import { useMemo } from "react";
import { cn, formatDate } from "@shared/lib";
import { Icon } from "@shared/ui";
import { useVideoFiltersQuery, type TimeOfDay, type TracingStatus } from "@entities/video";
import type { VideoFilterValues } from "../model/types";

export interface ActiveFilterChipsProps {
  value: VideoFilterValues;
  onChange: (next: VideoFilterValues) => void;
  onReset?: () => void;
  className?: string;
}

const DATE_PRESET_LABELS: Record<Exclude<VideoFilterValues["datePreset"], "all" | "custom">, string> = {
  today: "Сегодня",
  "7d": "7 дней",
  "30d": "30 дней",
};

const TRACING_STATUS_LABELS: Record<TracingStatus, string> = {
  done: "Готово",
  run: "В процессе",
  queued: "В очереди",
  error: "Ошибка",
};

const TIME_OF_DAY_LABELS: Record<TimeOfDay, string> = {
  morning: "Утро",
  day: "День",
  evening: "Вечер",
  night: "Ночь",
};

interface ChipItem {
  key: string;
  label: string;
  onRemove: () => void;
}

export function ActiveFilterChips({
  value,
  onChange,
  className,
}: ActiveFilterChipsProps) {
  const { data: filtersData } = useVideoFiltersQuery(value.authorIds.length > 0);

  const authorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const author of filtersData?.authors ?? []) {
      map.set(author.id, author.short_name);
    }
    return map;
  }, [filtersData]);

  const chips: ChipItem[] = [];

  if (value.datePreset === "custom") {
    if (value.dateFrom || value.dateTo) {
      const fromText = value.dateFrom ? formatDate(value.dateFrom) : "…";
      const toText = value.dateTo ? formatDate(value.dateTo) : "…";
      chips.push({
        key: "date-custom",
        label: `Дата: ${fromText} — ${toText}`,
        onRemove: () =>
          onChange({ ...value, datePreset: "all", dateFrom: "", dateTo: "" }),
      });
    }
  } else if (value.datePreset !== "all") {
    chips.push({
      key: `date-${value.datePreset}`,
      label: `Дата: ${DATE_PRESET_LABELS[value.datePreset]}`,
      onRemove: () =>
        onChange({ ...value, datePreset: "all", dateFrom: "", dateTo: "" }),
    });
  }

  const durFrom = value.durationFrom.trim();
  const durTo = value.durationTo.trim();
  if (durFrom || durTo) {
    const parts: string[] = [];
    if (durFrom) parts.push(`от ${durFrom}`);
    if (durTo) parts.push(`до ${durTo}`);
    chips.push({
      key: "duration",
      label: `Длительность: ${parts.join(" ")}`,
      onRemove: () => onChange({ ...value, durationFrom: "", durationTo: "" }),
    });
  }

  for (const status of value.tracingStatuses) {
    chips.push({
      key: `status-${status}`,
      label: `Трассы: ${TRACING_STATUS_LABELS[status]}`,
      onRemove: () =>
        onChange({
          ...value,
          tracingStatuses: value.tracingStatuses.filter((item) => item !== status),
        }),
    });
  }

  for (const timeOfDay of value.timesOfDay) {
    chips.push({
      key: `tod-${timeOfDay}`,
      label: `Время суток: ${TIME_OF_DAY_LABELS[timeOfDay]}`,
      onRemove: () =>
        onChange({
          ...value,
          timesOfDay: value.timesOfDay.filter((item) => item !== timeOfDay),
        }),
    });
  }

  for (const authorId of value.authorIds) {
    const name = authorMap.get(authorId) ?? authorId.slice(0, 8);
    chips.push({
      key: `author-${authorId}`,
      label: `Загрузивший: ${name}`,
      onRemove: () =>
        onChange({
          ...value,
          authorIds: value.authorIds.filter((item) => item !== authorId),
        }),
    });
  }

  if (chips.length === 0) return null;

  return (
    <div
      className={cn(className)}
      role="region"
      aria-label="Активные фильтры"
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 10,
      }}
    >
      {chips.map((chip) => (
        <span
          key={chip.key}
          style={{
            display: "inline-flex",
            alignItems: "center",
            height: 24,
            padding: "4px 6px 4px 8px",
            gap: 4,
            borderRadius: 4,
            border: "none",
            backgroundColor: "var(--color-accent-soft-strong)",
            fontSize: 12,
            lineHeight: "14px",
            fontWeight: 700,
            color: "var(--color-text)",
            whiteSpace: "nowrap",
          }}
        >
          <span>{chip.label}</span>
          <button
            type="button"
            onClick={chip.onRemove}
            aria-label={`Удалить фильтр ${chip.label}`}
            style={{
              width: 12,
              height: 12,
              padding: 0,
              border: "none",
              background: "transparent",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              flexShrink: 0,
            }}
          >
            <Icon name="xCircle" size={12} />
          </button>
        </span>
      ))}
    </div>
  );
}
