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
  gap: 2,
};

const sectionHeaderStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  height: 40,
  padding: "12px 12px",
  margin: 0,
};

const sectionTitleStyle: CSSProperties = {
  fontSize: 14,
  fontWeight: 700,
  lineHeight: "16px",
  color: "#000000",
  margin: 0,
};

const sectionBodyStyle: CSSProperties = {
  padding: "0 12px",
  display: "flex",
  flexDirection: "column",
  gap: 4,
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
        width: "100%",
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
        backgroundColor: "var(--color-bg)",
        border: "none",
        borderRadius: 0,
        overflow: "hidden",
        height: "100%",
        ...style,
      }}
    >
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "0 0 64px",
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            padding: "24px 12px 0",
            backgroundColor: "var(--color-bg)",
          }}
        >
          <span
            style={{
              fontSize: 18,
              fontWeight: 700,
              lineHeight: "20px",
              color: "var(--color-text)",
            }}
          >
            Фильтрация видео
          </span>
        </div>

        {/* Дата загрузки в систему */}
        <section style={sectionStyle}>
          <div style={sectionHeaderStyle}>
            <h3 style={sectionTitleStyle}>Дата загрузки в систему</h3>
            <Icon name="caretDown" size={16} />
          </div>
          <div style={sectionBodyStyle}>
            <select
              className="va-input"
              aria-label="Дата загрузки в систему"
              style={{ height: 40, borderRadius: 10, padding: "10px" }}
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
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 4 }}>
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
          </div>
        </section>

        {/* Продолжительность */}
        <section style={sectionStyle}>
          <div style={sectionHeaderStyle}>
            <h3 style={sectionTitleStyle}>Продолжительность</h3>
            <Icon name="caretDown" size={16} />
          </div>
          <div style={sectionBodyStyle}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 24px 1fr",
                alignItems: "center",
                gap: 12,
              }}
            >
              <Input
                type="text"
                aria-label="Продолжительность от"
                placeholder="От"
                leftIcon={<Icon name="timer" size={20} />}
                style={{ height: 40, borderRadius: 10 }}
                value={draft.durationFrom}
                error={durationFromInvalid ? "Формат чч:мм:сс" : undefined}
                onChange={(event) =>
                  setDraft((prev) => ({ ...prev, durationFrom: event.target.value }))
                }
              />
              <span
                aria-hidden="true"
                style={{ height: 1, backgroundColor: "var(--color-border)", width: 24 }}
              />
              <Input
                type="text"
                aria-label="Продолжительность до"
                placeholder="До"
                leftIcon={<Icon name="timer" size={20} />}
                style={{ height: 40, borderRadius: 10 }}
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
          </div>
        </section>

        {/* Обработка трасс */}
        <section style={sectionStyle}>
          <div style={sectionHeaderStyle}>
            <h3 style={sectionTitleStyle}>Обработка трасс</h3>
            <Icon name="caretDown" size={16} />
          </div>
          <div style={sectionBodyStyle}>
            {TRACING_STATUS_OPTIONS.map((option) => (
              <div key={option.value} style={{ padding: "6px 8px", height: 30, display: "flex", alignItems: "center" }}>
                <Checkbox
                  checked={draft.tracingStatuses.includes(option.value)}
                  onChange={(checked) =>
                    setDraft((prev) => ({
                      ...prev,
                      tracingStatuses: toggleItem(prev.tracingStatuses, option.value, checked),
                    }))
                  }
                  label={
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      <span
                        aria-hidden="true"
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: "var(--radius-full)",
                          backgroundColor: option.dotColor,
                          flexShrink: 0,
                        }}
                      />
                      <span>{option.label}</span>
                    </span>
                  }
                />
              </div>
            ))}
          </div>
        </section>

        {/* Время суток */}
        <section style={sectionStyle}>
          <div style={sectionHeaderStyle}>
            <h3 style={sectionTitleStyle}>Время суток</h3>
            <Icon name="caretDown" size={16} />
          </div>
          <div style={sectionBodyStyle}>
            {TIME_OF_DAY_OPTIONS.map((option) => (
              <div key={option.value} style={{ padding: "6px 8px", height: 30, display: "flex", alignItems: "center" }}>
                <Checkbox
                  checked={draft.timesOfDay.includes(option.value)}
                  onChange={(checked) =>
                    setDraft((prev) => ({
                      ...prev,
                      timesOfDay: toggleItem(prev.timesOfDay, option.value, checked),
                    }))
                  }
                  label={
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      <Icon name={option.icon} size={15} />
                      <span>{option.label}</span>
                    </span>
                  }
                />
              </div>
            ))}
          </div>
        </section>

        {/* Загрузивший */}
        <section style={sectionStyle}>
          <div style={sectionHeaderStyle}>
            <h3 style={sectionTitleStyle}>Загрузивший</h3>
            <Icon name="caretDown" size={16} />
          </div>
          <div style={sectionBodyStyle}>
            <Input
              type="text"
              placeholder="Поиск"
              aria-label="Поиск по ФИО"
              value={authorSearch}
              style={{ height: 40, borderRadius: 10, backgroundColor: "var(--color-surface-hover)", borderColor: "transparent" }}
              rightIcon={<Icon name="magnifyingGlassSmall" size={16} />}
              onChange={(event) => setAuthorSearch(event.target.value)}
            />
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 4,
                maxHeight: 190,
                overflowY: "auto",
                paddingRight: 2,
                marginTop: 4,
              }}
            >
              <div style={{ padding: "6px 8px", height: 30, display: "flex", alignItems: "center" }}>
                <Checkbox
                  checked={draft.authorIds.length === 0}
                  onChange={(checked) => {
                    if (checked) {
                      setDraft((prev) => ({ ...prev, authorIds: [] }));
                    }
                  }}
                  label="Все"
                />
              </div>
              {isAuthorsLoading ? (
                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 8px" }}>
                  <Spinner size={14} />
                  <span style={{ fontSize: 12, color: "var(--color-text-secondary)" }}>
                    Загрузка списка…
                  </span>
                </div>
              ) : filteredAuthors.length === 0 ? (
                <span style={{ fontSize: 12, color: "var(--color-text-muted)", padding: "2px 8px" }}>
                  Авторы не найдены
                </span>
              ) : (
                filteredAuthors.map((author) => (
                  <div key={author.id} style={{ padding: "6px 8px", height: 30, display: "flex", alignItems: "center" }}>
                    <Checkbox
                      checked={draft.authorIds.includes(author.id)}
                      onChange={(checked) =>
                        setDraft((prev) => ({
                          ...prev,
                          authorIds: toggleItem(prev.authorIds, author.id, checked),
                        }))
                      }
                      label={<span title={author.full_name}>{author.short_name}</span>}
                    />
                  </div>
                ))
              )}
            </div>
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
          gap: 12,
          height: 64,
          alignItems: "center",
          padding: "12px",
          borderTop: "1px solid var(--color-divider)",
          backgroundColor: "var(--color-bg)",
        }}
      >
        <Button
          variant="primary"
          size="md"
          disabled={hasValidationError}
          onClick={handleApply}
          fullWidth
          rightIcon={<Icon name="check" size={16} style={{ filter: "brightness(0) invert(1)" }} />}
          style={{ height: 40, borderRadius: 10, fontWeight: 700 }}
        >
          Применить
        </Button>
        <Button
          variant="ghost"
          size="md"
          onClick={handleReset}
          fullWidth
          rightIcon={<Icon name="close" size={12} />}
          style={{ height: 40, borderRadius: 10, fontWeight: 700, color: "var(--color-text)" }}
        >
          Сброс
        </Button>
      </div>
    </aside>
  );
}
