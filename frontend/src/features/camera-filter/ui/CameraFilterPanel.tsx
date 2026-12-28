import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@shared/lib";
import { Button, Checkbox, Icon, Spinner } from "@shared/ui";
import { useCameraFiltersQuery } from "@entities/camera";
import { EMPTY_CAMERA_FILTERS, type CameraFilterValues } from "../model/types";

export interface CameraFilterPanelProps {
  value: CameraFilterValues;
  onApply: (next: CameraFilterValues) => void;
  onReset: () => void;
  onClose?: () => void;
  className?: string;
}

interface CollapsibleSectionProps {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}

function CollapsibleSection({
  title,
  defaultOpen = true,
  children,
}: CollapsibleSectionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <section>
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        style={{
          width: "100%",
          height: 40,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          padding: 12,
          border: "none",
          background: "transparent",
          cursor: "pointer",
          textAlign: "left",
        }}
      >
        <span
          style={{
            fontSize: 14,
            lineHeight: "16px",
            fontWeight: 700,
            color: "#000000",
          }}
        >
          {title}
        </span>
        <Icon name={isOpen ? "caretDown" : "caretUp"} size={16} />
      </button>
      {isOpen && (
        <div style={{ padding: "0 12px", marginTop: 2 }}>{children}</div>
      )}
    </section>
  );
}

function parseNonNegativeInt(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return undefined;
  return parsed;
}

function toggleItem<T>(items: T[], target: T, checked: boolean): T[] {
  if (checked) {
    return items.includes(target) ? items : [...items, target];
  }
  return items.filter((item) => item !== target);
}

export function CameraFilterPanel({
  value,
  onApply,
  onReset,
  className,
}: CameraFilterPanelProps) {
  const [draft, setDraft] = useState<CameraFilterValues>(value);
  const [videosFromText, setVideosFromText] = useState(
    value.videos_from !== undefined ? String(value.videos_from) : "",
  );
  const [videosToText, setVideosToText] = useState(
    value.videos_to !== undefined ? String(value.videos_to) : "",
  );
  const [modelDropdownOpen, setModelDropdownOpen] = useState(false);
  const modelSelectRef = useRef<HTMLDivElement | null>(null);

  const { data: options, isLoading, isError, refetch } = useCameraFiltersQuery();

  useEffect(() => {
    setDraft(value);
    setVideosFromText(
      value.videos_from !== undefined ? String(value.videos_from) : "",
    );
    setVideosToText(
      value.videos_to !== undefined ? String(value.videos_to) : "",
    );
  }, [value]);

  useEffect(() => {
    if (!modelDropdownOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (
        modelSelectRef.current &&
        target &&
        !modelSelectRef.current.contains(target)
      ) {
        setModelDropdownOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setModelDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [modelDropdownOpen]);

  const parsedFrom = parseNonNegativeInt(videosFromText);
  const parsedTo = parseNonNegativeInt(videosToText);
  const rangeInvalid =
    parsedFrom !== undefined && parsedTo !== undefined && parsedFrom > parsedTo;

  const handleApply = () => {
    if (rangeInvalid) return;
    setModelDropdownOpen(false);
    onApply({
      videos_from: parsedFrom,
      videos_to: parsedTo,
      model: draft.model,
      camera_type_cd: draft.camera_type_cd,
      camera_class_cd: draft.camera_class_cd,
    });
  };

  const handleReset = () => {
    setDraft(EMPTY_CAMERA_FILTERS);
    setVideosFromText("");
    setVideosToText("");
    setModelDropdownOpen(false);
    onReset();
  };

  return (
    <aside
      className={cn(className)}
      aria-label="Фильтры камер"
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        width: "100%",
        backgroundColor: "var(--color-bg)",
      }}
    >
      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          gap: 16,
          paddingBottom: 64,
        }}
      >
        <CollapsibleSection title="Кол-во загруженных видео" defaultOpen>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
            }}
          >
            <input
              className="va-input"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              placeholder="От"
              aria-label="Кол-во загруженных видео от"
              value={videosFromText}
              onChange={(event) => {
                setVideosFromText(event.target.value);
                setDraft((prev) => ({
                  ...prev,
                  videos_from: parseNonNegativeInt(event.target.value),
                }));
              }}
              style={{
                flex: 1,
                minWidth: 0,
                height: 40,
                borderRadius: 10,
                padding: "0 10px",
                fontSize: 14,
                lineHeight: "18px",
              }}
            />
            <span
              aria-hidden="true"
              style={{
                width: 24,
                height: 1,
                backgroundColor: "var(--color-border)",
                flexShrink: 0,
              }}
            />
            <input
              className="va-input"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              placeholder="До"
              aria-label="Кол-во загруженных видео до"
              value={videosToText}
              onChange={(event) => {
                setVideosToText(event.target.value);
                setDraft((prev) => ({
                  ...prev,
                  videos_to: parseNonNegativeInt(event.target.value),
                }));
              }}
              style={{
                flex: 1,
                minWidth: 0,
                height: 40,
                borderRadius: 10,
                padding: "0 10px",
                fontSize: 14,
                lineHeight: "18px",
              }}
            />
          </div>
          {rangeInvalid && (
            <div
              role="alert"
              style={{
                marginTop: 6,
                fontSize: 12,
                color: "var(--color-status-error-text)",
              }}
            >
              Значение «От» не может быть больше «До»
            </div>
          )}
        </CollapsibleSection>

        {isLoading && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "12px",
              fontSize: 13,
              color: "var(--color-text-secondary)",
            }}
          >
            <Spinner size={16} />
            <span>Загрузка фильтров...</span>
          </div>
        )}

        {isError && (
          <div
            style={{
              padding: "12px",
              display: "flex",
              flexDirection: "column",
              gap: 8,
              fontSize: 13,
              color: "var(--color-status-error-text)",
            }}
          >
            <span>Не удалось загрузить варианты фильтров.</span>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                void refetch();
              }}
            >
              Повторить
            </Button>
          </div>
        )}

        {options && (
          <>
            <CollapsibleSection title="Модель камеры" defaultOpen>
              {options.models.length === 0 ? (
                <div style={{ fontSize: 12, color: "var(--color-text-muted)" }}>
                  Нет доступных моделей
                </div>
              ) : (
                <div ref={modelSelectRef} style={{ position: "relative" }}>
                  <div
                    role="combobox"
                    tabIndex={0}
                    aria-expanded={modelDropdownOpen}
                    aria-haspopup="listbox"
                    aria-label="Модель камеры"
                    onClick={() => setModelDropdownOpen((prev) => !prev)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setModelDropdownOpen((prev) => !prev);
                      }
                    }}
                    style={{
                      minHeight: 40,
                      padding: "8px 10px",
                      border: `1px solid ${
                        modelDropdownOpen
                          ? "var(--color-accent)"
                          : "var(--color-border)"
                      }`,
                      borderRadius: 10,
                      backgroundColor: "#ffffff",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                      cursor: "pointer",
                      transition: "border-color 0.15s ease",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        gap: 6,
                        flex: 1,
                        minWidth: 0,
                      }}
                    >
                      {draft.model.length === 0 ? (
                        <span
                          style={{
                            fontSize: 14,
                            lineHeight: "18px",
                            color: "rgba(7, 7, 7, 0.58)",
                          }}
                        >
                          Выберите значение
                        </span>
                      ) : (
                        draft.model.map((modelName) => (
                          <span
                            key={modelName}
                            style={{
                              height: 24,
                              backgroundColor: "rgba(7, 7, 7, 0.1)",
                              borderRadius: 4,
                              padding: "4px 6px 4px 8px",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              fontSize: 12,
                              lineHeight: "14px",
                              fontWeight: 700,
                              color: "rgba(7, 7, 7, 0.93)",
                              maxWidth: "100%",
                            }}
                          >
                            <span
                              style={{
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {modelName}
                            </span>
                            <button
                              type="button"
                              aria-label={`Убрать ${modelName}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                setDraft((prev) => ({
                                  ...prev,
                                  model: prev.model.filter(
                                    (item) => item !== modelName,
                                  ),
                                }));
                              }}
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
                        ))
                      )}
                    </div>
                    <Icon
                      name="caretDown"
                      size={12}
                      style={{
                        transform: modelDropdownOpen
                          ? "rotate(180deg)"
                          : undefined,
                        transition: "transform 0.15s ease",
                      }}
                    />
                  </div>

                  {modelDropdownOpen && (
                    <div
                      role="listbox"
                      aria-multiselectable="true"
                      style={{
                        position: "absolute",
                        left: 0,
                        right: 0,
                        top: "calc(100% + 4px)",
                        zIndex: 30,
                        backgroundColor: "#ffffff",
                        border: "1px solid var(--color-border)",
                        borderRadius: 10,
                        boxShadow: "var(--shadow-md)",
                        padding: 6,
                        maxHeight: 220,
                        overflowY: "auto",
                        display: "flex",
                        flexDirection: "column",
                        gap: 2,
                      }}
                    >
                      {options.models.map((modelName) => (
                        <div
                          key={modelName}
                          style={{
                            padding: "6px 8px",
                            borderRadius: 6,
                            minHeight: 30,
                            display: "flex",
                            alignItems: "center",
                          }}
                        >
                          <Checkbox
                            checked={draft.model.includes(modelName)}
                            label={
                              <span style={{ fontSize: 14, lineHeight: "18px" }}>
                                {modelName}
                              </span>
                            }
                            onChange={(checked) =>
                              setDraft((prev) => ({
                                ...prev,
                                model: toggleItem(
                                  prev.model,
                                  modelName,
                                  checked,
                                ),
                              }))
                            }
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </CollapsibleSection>

            <CollapsibleSection title="Тип камеры" defaultOpen>
              {options.types.length === 0 ? (
                <div style={{ fontSize: 12, color: "var(--color-text-muted)" }}>
                  Нет доступных типов
                </div>
              ) : (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                  }}
                >
                  {options.types.map((item) => (
                    <div
                      key={item.cd}
                      style={{
                        padding: "6px 8px",
                        borderRadius: 6,
                        minHeight: 30,
                        display: "flex",
                        alignItems: "center",
                      }}
                    >
                      <Checkbox
                        checked={draft.camera_type_cd.includes(item.cd)}
                        label={
                          <span style={{ fontSize: 14, lineHeight: "18px" }}>
                            {item.name}
                          </span>
                        }
                        onChange={(checked) =>
                          setDraft((prev) => ({
                            ...prev,
                            camera_type_cd: toggleItem(
                              prev.camera_type_cd,
                              item.cd,
                              checked,
                            ),
                          }))
                        }
                      />
                    </div>
                  ))}
                </div>
              )}
            </CollapsibleSection>

            <CollapsibleSection title="Класс камеры" defaultOpen>
              {options.classes.length === 0 ? (
                <div style={{ fontSize: 12, color: "var(--color-text-muted)" }}>
                  Нет доступных классов
                </div>
              ) : (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                  }}
                >
                  {options.classes.map((item) => (
                    <div
                      key={item.cd}
                      style={{
                        padding: "6px 8px",
                        borderRadius: 6,
                        minHeight: 30,
                        display: "flex",
                        alignItems: "center",
                      }}
                    >
                      <Checkbox
                        checked={draft.camera_class_cd.includes(item.cd)}
                        label={
                          <span style={{ fontSize: 14, lineHeight: "18px" }}>
                            {item.name}
                          </span>
                        }
                        onChange={(checked) =>
                          setDraft((prev) => ({
                            ...prev,
                            camera_class_cd: toggleItem(
                              prev.camera_class_cd,
                              item.cd,
                              checked,
                            ),
                          }))
                        }
                      />
                    </div>
                  ))}
                </div>
              )}
            </CollapsibleSection>
          </>
        )}
      </div>

      <footer
        style={{
          height: 64,
          padding: 12,
          gap: 12,
          borderTop: "1px solid var(--color-divider)",
          backgroundColor: "var(--color-bg)",
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          alignItems: "center",
          flexShrink: 0,
        }}
      >
        <Button
          type="button"
          variant="primary"
          fullWidth
          disabled={rangeInvalid}
          rightIcon={<Icon name="check" size={18} />}
          onClick={handleApply}
          style={{
            height: 40,
            borderRadius: 10,
            padding: "8px 8px 8px 16px",
            backgroundColor: "var(--color-accent)",
            color: "#f2e8fd",
            fontSize: 14,
            lineHeight: "16px",
            fontWeight: 700,
            gap: 6,
          }}
        >
          Применить
        </Button>
        <Button
          type="button"
          variant="ghost"
          fullWidth
          rightIcon={<Icon name="close" size={18} />}
          onClick={handleReset}
          style={{
            height: 40,
            padding: 0,
            background: "transparent",
            border: "none",
            color: "var(--color-text)",
            fontSize: 14,
            lineHeight: "16px",
            fontWeight: 700,
            gap: 6,
          }}
        >
          Сброс
        </Button>
      </footer>
    </aside>
  );
}
