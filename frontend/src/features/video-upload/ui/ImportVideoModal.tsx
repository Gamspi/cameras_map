import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent,
} from "react";
import { formatBytes } from "@shared/lib";
import { Button, Icon, Modal } from "@shared/ui";
import type { VideoUploadResponse } from "@entities/video";
import { getUploadFileKey, useVideoUpload } from "../model/useVideoUpload";

export interface ImportVideoModalProps {
  open: boolean;
  onClose: () => void;
  cameraId: string;
  cameraCode?: string;
  cameraName?: string;
  onUploaded?: (response: VideoUploadResponse) => void;
}

export function ImportVideoModal({
  open,
  onClose,
  cameraId,
  cameraCode,
  cameraName,
  onUploaded,
}: ImportVideoModalProps) {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const {
    uploadFiles,
    abort,
    reset,
    isUploading,
    progress,
    fileStates,
    result,
    error,
  } = useVideoUpload({ onUploaded });

  useEffect(() => {
    if (!open) {
      reset();
      setSelectedFiles([]);
      setIsDragging(false);
    }
  }, [open, reset]);

  const appendFiles = useCallback((incoming: FileList | File[]) => {
    const arr = Array.from(incoming);
    if (arr.length === 0) return;

    setSelectedFiles((prev) => {
      const existingKeys = new Set(prev.map(getUploadFileKey));
      const next = [...prev];
      for (const file of arr) {
        const key = getUploadFileKey(file);
        if (!existingKeys.has(key)) {
          existingKeys.add(key);
          next.push(file);
        }
      }
      return next;
    });
  }, []);

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    if (isUploading || result) return;
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      appendFiles(event.dataTransfer.files);
    }
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isUploading && !result) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
  };

  const handleRemoveFile = (key: string) => {
    setSelectedFiles((prev) =>
      prev.filter((file) => getUploadFileKey(file) !== key),
    );
  };

  const handleUploadClick = async () => {
    if (selectedFiles.length === 0 || isUploading) return;
    await uploadFiles(cameraId, selectedFiles);
  };

  const handleResetAndAddMore = () => {
    reset();
    setSelectedFiles([]);
  };

  const handleCancelOrClose = () => {
    if (isUploading) {
      abort();
      return;
    }
    onClose();
  };

  const cameraLabel =
    cameraCode && cameraName
      ? `${cameraCode} — ${cameraName}`
      : cameraCode || cameraName || cameraId;

  const hasResult = result !== null;

  return (
    <Modal
      open={open}
      onClose={handleCancelOrClose}
      closeOnBackdrop={!isUploading}
      title="Импорт видео"
      size="md"
      footer={
        hasResult ? (
          <>
            <Button variant="secondary" onClick={handleResetAndAddMore}>
              Загрузить ещё
            </Button>
            <Button variant="primary" onClick={onClose}>
              Готово
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={handleCancelOrClose}>
              {isUploading ? "Отменить загрузку" : "Отмена"}
            </Button>
            <Button
              variant="primary"
              disabled={selectedFiles.length === 0 || isUploading || !cameraId}
              onClick={handleUploadClick}
            >
              {isUploading ? `Загрузка ${progress}%` : "Загрузить выбранные"}
            </Button>
          </>
        )
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {/* Camera binding banner */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "9px 12px",
            borderRadius: "var(--radius-md)",
            backgroundColor: "var(--color-surface-hover)",
            border: "1px solid var(--color-border)",
            fontSize: 13,
          }}
        >
          <span style={{ color: "var(--color-text-secondary)", flexShrink: 0 }}>
            Камера:
          </span>
          <span
            style={{
              fontWeight: 600,
              color: "var(--color-text)",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
            title={cameraLabel}
          >
            {cameraLabel}
          </span>
        </div>

        {/* Dropzone (hidden after upload result so status list is clear) */}
        {!hasResult && (
          <div
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              padding: "28px 20px",
              borderRadius: "var(--radius-lg)",
              border: `1.5px dashed ${
                isDragging ? "var(--color-accent)" : "var(--color-border-strong)"
              }`,
              backgroundColor: isDragging
                ? "var(--color-accent-soft)"
                : "var(--color-surface-hover)",
              textAlign: "center",
              transition: "border-color 0.15s ease, background-color 0.15s ease",
            }}
          >
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: "var(--radius-full)",
                backgroundColor: "var(--color-accent)",
                boxShadow: "0 0 0 6px var(--color-accent-soft)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon name="upload" size={20} />
            </div>

            <div>
              <div style={{ fontSize: 14, fontWeight: 500, color: "var(--color-text)" }}>
                Перетащите видеофайлы сюда
              </div>
              <div
                style={{
                  marginTop: 2,
                  fontSize: 12,
                  color: "var(--color-text-secondary)",
                }}
              >
                Поддерживаемый формат: .mp4 (можно выбрать несколько файлов)
              </div>
              <div
                style={{
                  marginTop: 4,
                  fontSize: 11,
                  color: "var(--color-text-secondary)",
                  opacity: 0.85,
                }}
              >
                Файлы mp4 до 2 ГБ загружаются напрямую в MinIO частями
              </div>
            </div>

            <input
              ref={inputRef}
              type="file"
              multiple
              accept=".mp4,video/mp4"
              style={{ display: "none" }}
              onChange={(event) => {
                if (event.target.files) {
                  appendFiles(event.target.files);
                }
                event.target.value = "";
              }}
            />

            <Button
              variant="secondary"
              size="sm"
              disabled={isUploading}
              onClick={() => inputRef.current?.click()}
            >
              Загрузить
            </Button>
          </div>
        )}

        {/* Top-level error */}
        {error && (
          <div
            role="alert"
            style={{
              padding: "10px 12px",
              borderRadius: "var(--radius-md)",
              backgroundColor: "var(--color-status-error-bg)",
              border: "1px solid var(--color-status-error-border)",
              color: "var(--color-status-error-text)",
              fontSize: 13,
            }}
          >
            {error}
          </div>
        )}

        {/* Selected files list before / during upload */}
        {!hasResult && selectedFiles.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                fontSize: 12,
                color: "var(--color-text-secondary)",
              }}
            >
              <span>Выбрано файлов: {selectedFiles.length}</span>
              {isUploading && (
                <span style={{ fontWeight: 600, color: "var(--color-accent)" }}>
                  {progress}%
                </span>
              )}
            </div>

            {isUploading && (
              <div
                style={{
                  width: "100%",
                  height: 6,
                  borderRadius: "var(--radius-full)",
                  backgroundColor: "var(--color-surface-subtle)",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${progress}%`,
                    height: "100%",
                    borderRadius: "var(--radius-full)",
                    backgroundColor: "var(--color-accent)",
                    transition: "width 0.15s ease",
                  }}
                />
              </div>
            )}

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 6,
                maxHeight: 240,
                overflowY: "auto",
              }}
            >
              {selectedFiles.map((file) => {
                const key = getUploadFileKey(file);
                const state = fileStates[key];
                const filePercent = state?.progress ?? 0;
                const status = state?.status;
                const isFileUploading = status === "uploading";
                const isFileDone = status === "done";
                const isFileError = status === "error";

                return (
                  <div
                    key={key}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                      padding: "8px 10px",
                      borderRadius: "var(--radius-md)",
                      border: `1px solid ${
                        isFileError
                          ? "var(--color-status-error-border)"
                          : isFileDone
                            ? "var(--color-status-done-border)"
                            : "var(--color-border)"
                      }`,
                      backgroundColor: isFileError
                        ? "var(--color-status-error-bg)"
                        : isFileDone
                          ? "var(--color-status-done-bg)"
                          : "var(--color-surface)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                      }}
                    >
                      <Icon name={isFileError ? "xCircle" : "video"} size={18} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            fontSize: 13,
                            fontWeight: 500,
                            color: "var(--color-text)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                          title={file.name}
                        >
                          {file.name}
                        </div>
                        <div
                          style={{
                            fontSize: 11,
                            color: isFileError
                              ? "var(--color-status-error-text)"
                              : isFileDone
                                ? "var(--color-status-done-text)"
                                : "var(--color-text-secondary)",
                          }}
                        >
                          {formatBytes(file.size)}
                          {isFileUploading && " · Прямая загрузка в хранилище"}
                          {status === "pending" && isUploading && " · В очереди загрузки"}
                          {isFileDone && " · Загружен"}
                          {isFileError && state?.error ? ` · ${state.error}` : ""}
                        </div>
                      </div>

                      {isUploading ? (
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 500,
                            color: isFileError
                              ? "var(--color-status-error-text)"
                              : isFileDone
                                ? "var(--color-status-done-text)"
                                : "var(--color-accent)",
                            flexShrink: 0,
                          }}
                        >
                          {isFileError ? "Ошибка" : `${filePercent}%`}
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="va-icon-btn"
                          aria-label={`Убрать файл ${file.name}`}
                          onClick={() => handleRemoveFile(key)}
                        >
                          <Icon name="close" size={14} />
                        </button>
                      )}
                    </div>

                    {(isFileUploading || isFileDone || (isUploading && status === "pending")) && (
                      <div
                        style={{
                          width: "100%",
                          height: 4,
                          borderRadius: "var(--radius-full)",
                          backgroundColor: "var(--color-surface-subtle)",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: `${isFileDone ? 100 : filePercent}%`,
                            height: "100%",
                            borderRadius: "var(--radius-full)",
                            backgroundColor: isFileDone
                              ? "var(--color-status-done-text)"
                              : "var(--color-accent)",
                            transition: "width 0.15s ease",
                          }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Per-file result after 202 Accepted */}
        {hasResult && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontSize: 13, fontWeight: 500, color: "var(--color-text)" }}>
              Принято: {result.accepted.length} · Отклонено: {result.rejected.length}
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 8,
                maxHeight: 300,
                overflowY: "auto",
              }}
            >
              {result.accepted.map((item) => {
                const queueText =
                  item.queue_position !== null && item.queue_total !== null
                    ? ` · в очереди ${item.queue_position}/${item.queue_total}`
                    : "";

                return (
                  <div
                    key={`accepted-${item.id}`}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                      padding: "10px 12px",
                      borderRadius: "var(--radius-md)",
                      border: "1px solid var(--color-status-done-border)",
                      backgroundColor: "var(--color-status-done-bg)",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <Icon name="video" size={16} />
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: 500,
                          color: "var(--color-text)",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          flex: 1,
                        }}
                        title={item.name}
                      >
                        {item.name}
                      </span>
                      <span
                        style={{
                          fontSize: 11,
                          color: "var(--color-text-secondary)",
                          flexShrink: 0,
                        }}
                      >
                        {formatBytes(item.size_bytes)}
                      </span>
                    </div>
                    <div
                      style={{
                        height: 4,
                        borderRadius: "var(--radius-full)",
                        backgroundColor: "var(--color-status-done-text)",
                      }}
                    />
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 500,
                        color: "var(--color-status-done-text)",
                      }}
                    >
                      Принят · #{item.id}
                      {queueText}
                    </div>
                  </div>
                );
              })}

              {result.rejected.map((item, idx) => (
                <div
                  key={`rejected-${item.filename}-${idx}`}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                    padding: "10px 12px",
                    borderRadius: "var(--radius-md)",
                    border: "1px solid var(--color-status-error-border)",
                    backgroundColor: "var(--color-status-error-bg)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Icon name="xCircle" size={16} />
                    <span
                      style={{
                        fontSize: 13,
                        fontWeight: 500,
                        color: "var(--color-text)",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        flex: 1,
                      }}
                      title={item.filename}
                    >
                      {item.filename}
                    </span>
                  </div>
                  <div
                    style={{
                      height: 4,
                      borderRadius: "var(--radius-full)",
                      backgroundColor: "var(--color-status-error-text)",
                    }}
                  />
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 500,
                      color: "var(--color-status-error-text)",
                    }}
                  >
                    Отклонён: {item.reason}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
