import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@shared/lib";
import { Icon } from "@shared/ui";
import type { CameraGroupItem, CameraListItem } from "../model/types";

export interface CameraComplexCardProps {
  group: CameraGroupItem;
  selectedCameraId?: string | null;
  hoveredCameraId?: string | null;
  defaultExpanded?: boolean;
  onSelectCamera?: (camera: CameraListItem) => void;
  onOpenCamera?: (cameraId: string) => void;
  onImportCamera?: (camera: CameraListItem) => void;
  onHoverCamera?: (camera: CameraListItem | null) => void;
  onHoverGroup?: (group: CameraGroupItem | null) => void;
  renderCameraAction?: (camera: CameraListItem) => ReactNode;
  className?: string;
}

export function CameraComplexCard({
  group,
  selectedCameraId,
  hoveredCameraId,
  defaultExpanded = false,
  onSelectCamera,
  onOpenCamera,
  onImportCamera,
  onHoverCamera,
  onHoverGroup,
  renderCameraAction,
  className,
}: CameraComplexCardProps) {
  const hasSelectedInside = group.cameras.some((cam) => cam.id === selectedCameraId);
  const [expanded, setExpanded] = useState(defaultExpanded || hasSelectedInside);
  const [openMenuCameraId, setOpenMenuCameraId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (selectedCameraId && group.cameras.some((cam) => cam.id === selectedCameraId)) {
      setExpanded(true);
    }
  }, [selectedCameraId, group.cameras]);

  const isHovered =
    hoveredCameraId !== undefined &&
    hoveredCameraId !== null &&
    group.cameras.some((cam) => cam.id === hoveredCameraId);

  const isExpanded = expanded;

  useEffect(() => {
    if (!openMenuCameraId) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (menuContainerRef.current && target && !menuContainerRef.current.contains(target)) {
        setOpenMenuCameraId(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenMenuCameraId(null);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenuCameraId]);

  const showDefaultMenu = !renderCameraAction && Boolean(onOpenCamera || onImportCamera);

  return (
    <article
      className={cn(
        "va-camera-complex",
        hasSelectedInside && "is-active",
        isHovered && "is-hovered",
        className,
      )}
      onMouseEnter={() => onHoverGroup?.(group)}
      onMouseLeave={() => {
        onHoverGroup?.(null);
        onHoverCamera?.(null);
      }}
    >
      <h3 className="va-camera-complex-title">
        Комплекс камер #{group.camera_place_cd}
      </h3>
      <p className="va-camera-complex-address">{group.camera_place}</p>
      <div className="va-camera-complex-coords">
        <Icon name="mapPin" size={14} />
        <span>
          {group.latitude.toFixed(6)}, {group.longitude.toFixed(6)}
        </span>
      </div>

      <button
        type="button"
        className="va-camera-complex-toggle"
        aria-expanded={isExpanded}
        onClick={() => setExpanded((prev) => !prev)}
      >
        <span>Кол-во камер: {group.cameras.length}</span>
        <Icon name={isExpanded ? "caretUp" : "caretDown"} size={16} />
      </button>

      {isExpanded && (
        <div className="va-camera-complex-list">
          {group.cameras.map((camera) => {
            const isSelected = camera.id === selectedCameraId;
            const isMenuOpen = openMenuCameraId === camera.id;
            return (
              <div
                key={camera.id}
                className={cn("va-camera-item", isSelected && "is-selected")}
                onMouseEnter={() => onHoverCamera?.(camera)}
                onMouseLeave={() => onHoverCamera?.(null)}
              >
                <button
                  type="button"
                  className="va-camera-item-select"
                  onClick={() => onSelectCamera?.(camera)}
                >
                  <span
                    className="va-camera-item-icon-box"
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 4,
                      backgroundColor: "#f0eef1",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <Icon name="securityCamera" size={24} />
                  </span>
                  <div className="va-camera-item-info">
                    <div className="va-camera-item-name" title={camera.camera_name}>
                      {camera.camera_name}
                    </div>
                    <div className="va-camera-item-meta">
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 2,
                          flexShrink: 0,
                        }}
                      >
                        <Icon name="hash" size={14} />
                        id: {camera.camera_id}
                      </span>
                      {camera.camera_type && (
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 2,
                            minWidth: 0,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          <Icon name="videoCamera" size={14} />
                          <span
                            style={{
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {camera.camera_type}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                </button>
                {renderCameraAction ? (
                  <div className="va-camera-item-action">
                    {renderCameraAction(camera)}
                  </div>
                ) : showDefaultMenu ? (
                  <div
                    className="va-camera-item-action"
                    ref={isMenuOpen ? menuContainerRef : undefined}
                    style={{ position: "relative" }}
                  >
                    <button
                      type="button"
                      className="va-camera-item-menu-btn"
                      aria-label={`Действия камеры ${camera.camera_name}`}
                      aria-haspopup="menu"
                      aria-expanded={isMenuOpen}
                      onClick={(event) => {
                        event.stopPropagation();
                        setOpenMenuCameraId((prev) =>
                          prev === camera.id ? null : camera.id,
                        );
                      }}
                      style={{
                        width: 16,
                        height: 16,
                        padding: 0,
                        border: "none",
                        background: "transparent",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: "pointer",
                        borderRadius: 4,
                      }}
                    >
                      <Icon name="dotsThreeVertical" size={16} />
                    </button>

                    {isMenuOpen && (
                      <div
                        role="menu"
                        className="va-camera-item-menu"
                        onClick={(event) => event.stopPropagation()}
                        style={{
                          position: "absolute",
                          right: 0,
                          top: "calc(100% + 4px)",
                          zIndex: 40,
                          minWidth: 164,
                          padding: 4,
                          borderRadius: 8,
                          backgroundColor: "var(--color-surface)",
                          border: "1px solid var(--color-border)",
                          boxShadow: "var(--shadow-md)",
                          display: "flex",
                          flexDirection: "column",
                          gap: 2,
                        }}
                      >
                        {onOpenCamera && (
                          <button
                            type="button"
                            role="menuitem"
                            className="va-camera-item-menu-option"
                            onClick={() => {
                              setOpenMenuCameraId(null);
                              onOpenCamera(camera.id);
                            }}
                          >
                            Открыть камеру
                          </button>
                        )}
                        {onImportCamera && (
                          <button
                            type="button"
                            role="menuitem"
                            className="va-camera-item-menu-option"
                            onClick={() => {
                              setOpenMenuCameraId(null);
                              onImportCamera(camera);
                            }}
                          >
                            Импорт видео
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </article>
  );
}
