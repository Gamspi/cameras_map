import { useState, type ReactNode } from "react";
import { cn } from "@shared/lib";
import { Icon } from "@shared/ui";
import type { CameraGroupItem, CameraListItem } from "../model/types";

export interface CameraComplexCardProps {
  group: CameraGroupItem;
  selectedCameraId?: string | null;
  hoveredCameraId?: string | null;
  defaultExpanded?: boolean;
  onSelectCamera?: (camera: CameraListItem) => void;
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
  onHoverCamera,
  onHoverGroup,
  renderCameraAction,
  className,
}: CameraComplexCardProps) {
  const hasSelectedInside = group.cameras.some((cam) => cam.id === selectedCameraId);
  const [expanded, setExpanded] = useState(defaultExpanded || hasSelectedInside);
  const isHovered =
    hoveredCameraId !== undefined &&
    hoveredCameraId !== null &&
    group.cameras.some((cam) => cam.id === hoveredCameraId);

  const isExpanded = expanded || hasSelectedInside;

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
        <Icon name="mapPin" size={13} />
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
        <span>
          Кол-во камер: {group.cameras_count}
          {group.videos_count > 0 ? ` · Видео: ${group.videos_count}` : ""}
        </span>
        <Icon
          name={isExpanded ? "caretDown" : "caretRight"}
          size={14}
          style={{ opacity: 0.7 }}
        />
      </button>

      {isExpanded && (
        <div className="va-camera-complex-list">
          {group.cameras.map((camera) => {
            const isSelected = camera.id === selectedCameraId;
            return (
              <div
                key={camera.id}
                role="button"
                tabIndex={0}
                className={cn("va-camera-item", isSelected && "is-selected")}
                onClick={() => onSelectCamera?.(camera)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelectCamera?.(camera);
                  }
                }}
                onMouseEnter={() => onHoverCamera?.(camera)}
                onMouseLeave={() => onHoverCamera?.(null)}
              >
                <Icon name="videoCard" size={20} style={{ opacity: 0.85 }} />
                <div className="va-camera-item-info">
                  <div className="va-camera-item-name" title={camera.camera_name}>
                    {camera.camera_name}
                  </div>
                  <div className="va-camera-item-meta">
                    <span>#{camera.camera_id}</span>
                    <span>{camera.camera_type}</span>
                    {camera.videos_count > 0 && (
                      <span className="va-camera-item-videos">
                        {camera.videos_count} видео
                      </span>
                    )}
                  </div>
                </div>
                {renderCameraAction && (
                  <div
                    onClick={(event) => event.stopPropagation()}
                    onKeyDown={(event) => event.stopPropagation()}
                  >
                    {renderCameraAction(camera)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </article>
  );
}
