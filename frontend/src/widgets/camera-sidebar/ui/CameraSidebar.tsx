import { CameraComplexCard, type CameraGroupItem, type CameraListItem } from "@entities/camera";
import { CameraFilterPanel, type CameraFilterValues } from "@features/camera-filter";
import { cn } from "@shared/lib";
import { Button, EmptyState, Icon, Input, Spinner } from "@shared/ui";
import "./camera-sidebar.css";

export interface CameraSidebarProps {
  search: string;
  onSearchChange: (v: string) => void;
  filters: CameraFilterValues;
  filtersOpen: boolean;
  onToggleFilters: () => void;
  onApplyFilters: (v: CameraFilterValues) => void;
  onResetFilters: () => void;
  groups: CameraGroupItem[];
  total: number;
  loadedCount?: number;
  isLoading: boolean;
  selectedCamera: CameraListItem | null;
  onSelectCamera: (camera: CameraListItem | null) => void;
  onOpenCamera: (cameraId: string) => void;
  onImportClick: () => void;
  onHoverCamera: (cameraId: string | null) => void;
  onHoverPlace: (placeCd: number | null) => void;
}

function countActiveCameraFilters(filters: CameraFilterValues): number {
  return (
    (filters.videos_from !== undefined ? 1 : 0) +
    (filters.videos_to !== undefined ? 1 : 0) +
    filters.model.length +
    filters.camera_type_cd.length +
    filters.camera_class_cd.length
  );
}

export function CameraSidebar({
  search,
  onSearchChange,
  filters,
  filtersOpen,
  onToggleFilters,
  onApplyFilters,
  onResetFilters,
  groups,
  total,
  loadedCount,
  isLoading,
  selectedCamera,
  onSelectCamera,
  onOpenCamera,
  onImportClick,
  onHoverCamera,
  onHoverPlace,
}: CameraSidebarProps) {
  const activeFiltersCount = countActiveCameraFilters(filters);
  const filtersHighlighted = filtersOpen || activeFiltersCount > 0;

  return (
    <aside className="va-camera-sidebar" aria-label="Список камер">
      <div className="va-camera-sidebar-header">
        <div className="va-camera-sidebar-search">
          <Input
            placeholder="Поиск"
            aria-label="Поиск камер"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            leftIcon={<Icon name="magnifyingGlassSmall" size={16} />}
            rightIcon={
              search ? (
                <button
                  type="button"
                  aria-label="Очистить поиск"
                  onClick={() => onSearchChange("")}
                  style={{
                    border: "none",
                    background: "transparent",
                    padding: 2,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                  }}
                >
                  <Icon name="close" size={12} />
                </button>
              ) : undefined
            }
          />
        </div>

        <button
          type="button"
          className={cn(
            "va-camera-sidebar-filter-btn",
            filtersHighlighted && "is-active",
          )}
          aria-label="Фильтры камер"
          aria-pressed={filtersOpen}
          title="Фильтры"
          onClick={onToggleFilters}
        >
          <Icon name="funnel" size={16} />
          {activeFiltersCount > 0 && (
            <span className="va-camera-sidebar-filter-dot">
              {activeFiltersCount}
            </span>
          )}
        </button>

        {selectedCamera && (
          <Button
            type="button"
            variant="primary"
            size="sm"
            title={`Импортировать видео на камеру #${selectedCamera.camera_id}`}
            leftIcon={<Icon name="upload" size={14} />}
            onClick={onImportClick}
          >
            Импорт
          </Button>
        )}
      </div>

      {filtersOpen ? (
        <div className="va-camera-sidebar-filter-wrap">
          <CameraFilterPanel
            value={filters}
            onApply={onApplyFilters}
            onReset={onResetFilters}
            onClose={onToggleFilters}
          />
        </div>
      ) : (
        <>
          {activeFiltersCount > 0 && (
            <div className="va-camera-sidebar-import-bar">
              <span className="va-camera-sidebar-count">
                {loadedCount !== undefined && loadedCount < total ? (
                  <>
                    Показано: <strong>{loadedCount}</strong> из <strong>{total}</strong>{" "}
                    камер ({groups.length} компл.)
                  </>
                ) : (
                  <>
                    Комплексов: <strong>{groups.length}</strong> · Камер:{" "}
                    <strong>{total}</strong>
                  </>
                )}
              </span>
              <button
                type="button"
                className="va-camera-sidebar-open-link"
                onClick={onResetFilters}
              >
                Сбросить фильтры
              </button>
            </div>
          )}

          {selectedCamera && (
            <div className="va-camera-sidebar-selected-chip" role="status">
              <div className="va-camera-sidebar-selected-info">
                <span
                  className="va-camera-sidebar-selected-id"
                  title={selectedCamera.camera_name}
                >
                  Выбрана: #{selectedCamera.camera_id}
                </span>
              </div>
              <div className="va-camera-sidebar-selected-actions">
                <button
                  type="button"
                  className="va-camera-sidebar-open-link"
                  onClick={() => onOpenCamera(selectedCamera.id)}
                >
                  К камере →
                </button>
                <button
                  type="button"
                  className="va-camera-sidebar-clear-btn"
                  aria-label="Снять выбор камеры"
                  title="Снять выбор"
                  onClick={() => onSelectCamera(null)}
                >
                  ×
                </button>
              </div>
            </div>
          )}

          <div className="va-camera-sidebar-body">
            {isLoading ? (
              <div className="va-camera-sidebar-loading">
                <Spinner size={18} />
                <span>Загрузка камер...</span>
              </div>
            ) : groups.length === 0 ? (
              <EmptyState
                title="Камеры не найдены"
                description="Попробуйте изменить поисковый запрос или сбросить применённые фильтры."
                action={
                  search || activeFiltersCount > 0 ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        onSearchChange("");
                        onResetFilters();
                      }}
                    >
                      Сбросить
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="va-camera-sidebar-list">
                {groups.map((group) => (
                  <CameraComplexCard
                    key={group.camera_place_cd}
                    group={group}
                    selectedCameraId={selectedCamera?.id ?? null}
                    onSelectCamera={(camera) => onSelectCamera(camera)}
                    onHoverCamera={(camera) => onHoverCamera(camera?.id ?? null)}
                    onHoverGroup={(hovered) =>
                      onHoverPlace(hovered?.camera_place_cd ?? null)
                    }
                    renderCameraAction={(camera) => (
                      <button
                        type="button"
                        className="va-camera-sidebar-item-open"
                        onClick={() => onOpenCamera(camera.id)}
                      >
                        Открыть
                      </button>
                    )}
                  />
                ))}
              </div>
            )}
          </div>
          {activeFiltersCount === 0 && (
            <div className="va-camera-sidebar-import-bar va-camera-sidebar-footer">
              <span className="va-camera-sidebar-count">
                {loadedCount !== undefined && loadedCount < total ? (
                  <>
                    Показано: <strong>{loadedCount}</strong> из <strong>{total}</strong>{" "}
                    камер ({groups.length} компл.)
                  </>
                ) : (
                  <>
                    Комплексов: <strong>{groups.length}</strong> · Камер:{" "}
                    <strong>{total}</strong>
                  </>
                )}
              </span>
            </div>
          )}
        </>
      )}
    </aside>
  );
}
