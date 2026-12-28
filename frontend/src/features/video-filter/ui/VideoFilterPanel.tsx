import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { cn, parseDurationInput } from "@shared/lib";
import { Button, Checkbox, Icon, Input, Spinner, type IconName } from "@shared/ui";
import { useVideoFiltersQuery, type TimeOfDay, type TracingStatus } from "@entities/video";
import type { VideoDatePreset, VideoFilterValues } from "../model/types";

export interface VideoFilterPanelProps {
  value: VideoFilterValues;
  onApply: (next: VideoFilterValues) => void;
  onReset: () => void;
  className?: string;
  style?: CSSProperties;
}

const DATE_PRESET_OPTIONS: Array<{ value: VideoDatePreset; label: string }> = [
  { value: "all", label: "Все время" },
  { value: "today", label: "Сегодня" },
  { value: "7d", label: "7 дней" },
  { value: "30d", label: "30 дней" },
  { value: "custom", label: "Свой диапазон" },
];

const TRACING_STATUS_OPTIONS: Array<{
  value: TracingStatus;
  label: string;
  dotColor: string;
}> = [
  { value: "done", label: "Готово", dotColor: "var(--color-status-done-text)" },
  { value: "run", label: "В процессе", dotColor: "#eab308" },
  { value: "queued", label: "В очереди", dotColor: "var(--color-status-queued-text)" },
  { value: "error", label: "Ошибка", dotColor: "var(--color-status-error-text)" },
];

const TIME_OF_DAY_OPTIONS: Array<{
  value: TimeOfDay;
  label: string;
  icon: IconName;
}> = [
  { value: "morning", label: "Утро", icon: "morning" },
  { value: "day", label: "День", icon: "day" },
  { value: "evening", label: "Вечер", icon: "evening" },
  { value: "night", label: "Ночь", icon: "night" },
];

function toggleItem<T>(list: T[], item: T, checked: boolean): T[] {
  if (checked) {
    return list.includes(item) ? list : [...list, item];
  }
  return list.filter((entry) => entry !== item);
}

const sectionStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 8,
  paddingBottom: 14,
  borderBottom: "1px solid var(--color-border)",
};

const sectionTitleStyle: CSSProperties = {
  fontSize: 12,
  fontWeight: 600,
  color: "var(--color-text)",
  margin: 0,
};

export function VideoFilterPanel({
  value,
  onApply,
  onReset,
  className,
  style,
}: VideoFilterPanelProps) {
  const [draft, setDraft] = useState<VideoFilterValues>(value);
  const [authorSearch, setAuthorSearch] = useState("");
  const { data: filtersData, isLoading: isAuthorsLoading } = useVideoFiltersQuery();

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const authors = filtersData?.authors ?? [];
  const filteredAuthors = useMemo(() => {
    const query = authorSearch.trim().toLowerCase();
    if (!query) return authors;
    return authors.filter(
      (author) =>
        author.short_name.toLowerCase().includes(query) ||
        author.full_name.toLowerCase().includes(query) ||
        author.email.toLowerCase().includes(query),
    );
  }, [authors, authorSearch]);

  const durationFromInvalid =
    draft.durationFrom.trim() !== "" && parseDurationInput(draft.durationFrom) === undefined;
  const durationToInvalid =
    draft.durationTo.trim() !== "" && parseDurationInput(draft.durationTo) === undefined;

  const durationFromSec = parseDurationInput(draft.durationFrom);
  const durationToSec = parseDurationInput(draft.durationTo);
  const durationRangeInvalid =
    durationFromSec !== undefined &&
    durationToSec !== undefined &&
    durationFromSec > durationToSec;

  const dateRangeInvalid =
    draft.datePreset === "custom" &&
    Boolean(draft.dateFrom) &&
    Boolean(draft.dateTo) &&
    draft.dateFrom > draft.dateTo;

  const hasValidationError =
    durationFromInvalid || durationToInvalid || durationRangeInvalid || dateRangeInvalid;

  const handleApply = () => {
    if (hasValidationError) return;
    onApply(draft);
  };

  const handleReset = () => {
    setAuthorSearch("");
    onReset();
  };

  return (
    <aside
      className={cn(className)}
      aria-label="Фильтры видео"
      style={{
        width: "var(--filter-sidebar-width)",
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
        backgroundColor: "var(--color-surface)",
        border: "1px solid var(--color-border)",
        borderRadius: "var(--radius-lg)",
        overflow: "hidden",
        maxHeight: "100%",
        ...style,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "12px 14px",
          borderBottom: "1px solid var(--color-border)",
          backgroundColor: "var(--color-surface)",
        }}
      >
        <Icon name="funnel" size={16} />
        <span style={{ fontSize: 14, fontWeight: 600, color: "var(--color-text)" }}>
          Фильтры
        </span>
      </div>

      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "14px 14px 8px",
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        {/* Дата загрузки в систему */}
        <section style={sectionStyle}>
          <h3 style={sectionTitleStyle}>Дата загрузки в систему</h3>
          <select
            className="va-input"
            aria-label="Дата загрузки в систему"
            value={draft.datePreset}
            onChange={(event) => {
              const preset = event.target.value as VideoDatePreset;
              setDraft((prev) => ({
                ...prev,
                datePreset: preset,
                dateFrom: preset === "custom" ? prev.dateFrom : "",
                dateTo: preset === "custom" ? prev.dateTo : "",
              }));
            }}
          >
            {DATE_PRESET_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          {draft.datePreset === "custom" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 2 }}>
              <Input
                type="date"
                label="От"
                value={draft.dateFrom}
                onChange={(event) =>
                  setDraft((prev) => ({ ...prev, dateFrom: event.target.value }))
                }
              />
              <Input
                type="date"
                label="До"
                value={draft.dateTo}
                onChange={(event) =>
                  setDraft((prev) => ({ ...prev, dateTo: event.target.value }))
                }
                error={dateRangeInvalid ? "Дата «До» раньше даты «От»" : undefined}
              />
            </div>
          )}
        </section>

        {/* Продолжительность */}
        <section style={sectionStyle}>
          <h3 style={sectionTitleStyle}>Продолжительность</h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <Input
              type="text"
              label="От"
              placeholder="чч:мм:сс"
              value={draft.durationFrom}
              error={durationFromInvalid ? "Формат чч:мм:сс" : undefined}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, durationFrom: event.target.value }))
              }
            />
            <Input
              type="text"
              label="До"
              placeholder="чч:мм:сс"
              value={draft.durationTo}
              error={
                durationToInvalid
                  ? "Формат чч:мм:сс"
                  : durationRangeInvalid
                    ? "До < От"
                    : undefined
              }
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, durationTo: event.target.value }))
              }
            />
          </div>
        </section>

        {/* Обработка трасс */}
        <section style={sectionStyle}>
          <h3 style={sectionTitleStyle}>Обработка трасс</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {TRACING_STATUS_OPTIONS.map((option) => (
              <Checkbox
                key={option.value}
                checked={draft.tracingStatuses.includes(option.value)}
                onChange={(checked) =>
                  setDraft((prev) => ({
                    ...prev,
                    tracingStatuses: toggleItem(prev.tracingStatuses, option.value, checked),
                  }))
                }
                label={
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                    <span
                      aria-hidden="true"
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: "var(--radius-full)",
                        backgroundColor: option.dotColor,
                        flexShrink: 0,
                      }}
                    />
                    <span>{option.label}</span>
                  </span>
                }
              />
            ))}
          </div>
        </section>

        {/* Время суток */}
        <section style={sectionStyle}>
          <h3 style={sectionTitleStyle}>Время суток</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {TIME_OF_DAY_OPTIONS.map((option) => (
              <Checkbox
                key={option.value}
                checked={draft.timesOfDay.includes(option.value)}
                onChange={(checked) =>
                  setDraft((prev) => ({
                    ...prev,
                    timesOfDay: toggleItem(prev.timesOfDay, option.value, checked),
                  }))
                }
                label={
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                    <Icon name={option.icon} size={15} />
                    <span>{option.label}</span>
                  </span>
                }
              />
            ))}
          </div>
        </section>

        {/* Загрузивший */}
        <section style={{ ...sectionStyle, borderBottom: "none", paddingBottom: 6 }}>
          <h3 style={sectionTitleStyle}>Загрузивший</h3>
          <Input
            type="text"
            placeholder="Поиск по ФИО"
            value={authorSearch}
            leftIcon={<Icon name="magnifyingGlassSmall" size={14} />}
            onChange={(event) => setAuthorSearch(event.target.value)}
          />
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 8,
              maxHeight: 190,
              overflowY: "auto",
              paddingRight: 2,
              marginTop: 2,
            }}
          >
            <Checkbox
              checked={draft.authorIds.length === 0}
              onChange={(checked) => {
                if (checked) {
                  setDraft((prev) => ({ ...prev, authorIds: [] }));
                }
              }}
              label="Все"
            />
            {isAuthorsLoading ? (
              <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0" }}>
                <Spinner size={14} />
                <span style={{ fontSize: 12, color: "var(--color-text-secondary)" }}>
                  Загрузка списка…
                </span>
              </div>
            ) : filteredAuthors.length === 0 ? (
              <span style={{ fontSize: 12, color: "var(--color-text-muted)", padding: "2px 0" }}>
                Авторы не найдены
              </span>
            ) : (
              filteredAuthors.map((author) => (
                <Checkbox
                  key={author.id}
                  checked={draft.authorIds.includes(author.id)}
                  onChange={(checked) =>
                    setDraft((prev) => ({
                      ...prev,
                      authorIds: toggleItem(prev.authorIds, author.id, checked),
                    }))
                  }
                  label={<span title={author.full_name}>{author.short_name}</span>}
                />
              ))
            )}
          </div>
        </section>
      </div>

      {/* Sticky footer actions */}
      <div
        style={{
          position: "sticky",
          bottom: 0,
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 8,
          padding: "12px 14px",
          borderTop: "1px solid var(--color-border)",
          backgroundColor: "var(--color-surface)",
        }}
      >
        <Button
          variant="primary"
          size="sm"
          disabled={hasValidationError}
          onClick={handleApply}
          fullWidth
        >
          Применить
        </Button>
        <Button variant="secondary" size="sm" onClick={handleReset} fullWidth>
          Сброс
        </Button>
      </div>
    </aside>
  );
}
