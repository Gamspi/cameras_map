import { apiRequest, ApiError } from "@shared/api";
import type { AcceptedVideoItem } from "@entities/video";

export interface MultipartInitPayload {
  filename: string;
  size_bytes: number;
  content_type: string;
}

export interface MultipartPartUrl {
  part_number: number;
  url: string;
}

export interface MultipartInitResponse {
  upload_id: string;
  camera_id: string;
  object_key: string;
  filename: string;
  part_size: number;
  total_parts: number;
  expires_in: number;
  parts: MultipartPartUrl[];
}

export interface MultipartCompletedPart {
  part_number: number;
  etag: string;
}

export interface MultipartCompletePayload {
  upload_id: string;
  parts: MultipartCompletedPart[];
}

export interface UploadFileMultipartProgress {
  loadedBytes: number;
  totalBytes: number;
  percent: number;
}

export interface UploadFileMultipartOptions {
  onProgress?: (progress: UploadFileMultipartProgress) => void;
  signal?: AbortSignal;
  concurrency?: number;
}

const DEFAULT_CONCURRENCY = 3;

function createAbortError(message = "Upload aborted"): DOMException {
  return new DOMException(message, "AbortError");
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

function buildCameraMultipartPath(
  cameraId: string,
  action: "init" | "complete" | "abort",
): string {
  return `/cameras/${encodeURIComponent(cameraId)}/videos/multipart/${action}`;
}

export async function initMultipartUpload(
  cameraId: string,
  payload: MultipartInitPayload,
  signal?: AbortSignal,
): Promise<MultipartInitResponse> {
  return apiRequest<MultipartInitResponse>(
    buildCameraMultipartPath(cameraId, "init"),
    {
      method: "POST",
      body: payload,
      signal,
    },
  );
}

export async function completeMultipartUpload(
  cameraId: string,
  payload: MultipartCompletePayload,
  signal?: AbortSignal,
): Promise<AcceptedVideoItem> {
  return apiRequest<AcceptedVideoItem>(
    buildCameraMultipartPath(cameraId, "complete"),
    {
      method: "POST",
      body: payload,
      signal,
    },
  );
}

export async function abortMultipartUpload(
  cameraId: string,
  uploadId: string,
): Promise<void> {
  await apiRequest<void>(buildCameraMultipartPath(cameraId, "abort"), {
    method: "POST",
    body: { upload_id: uploadId },
  });
}

export function uploadPartWithProgress(
  url: string,
  chunk: Blob,
  onLoadedBytes?: (loaded: number) => void,
  signal?: AbortSignal,
): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url, true);
    // Do NOT attach Authorization header: presigned URL authenticates directly with MinIO.

    if (onLoadedBytes) {
      xhr.upload.onprogress = (event) => {
        if (event.loaded >= 0) {
          onLoadedBytes(Math.min(event.loaded, chunk.size));
        }
      };
    }

    const handleAbort = () => {
      xhr.abort();
    };

    const cleanup = () => {
      signal?.removeEventListener("abort", handleAbort);
    };

    if (signal) {
      signal.addEventListener("abort", handleAbort, { once: true });
    }

    xhr.onload = () => {
      cleanup();
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(
          new ApiError(
            xhr.status,
            `Ошибка загрузки части файла в хранилище (${xhr.status})`,
            "MULTIPART_PART_ERROR",
          ),
        );
        return;
      }

      const rawEtag = xhr.getResponseHeader("ETag");
      const etag = rawEtag?.trim();
      if (!etag) {
        reject(
          new ApiError(
            xhr.status,
            "Хранилище не вернуло заголовок ETag. Проверьте CORS-настройки MinIO (Expose-Headers: ETag).",
            "MISSING_ETAG",
          ),
        );
        return;
      }

      onLoadedBytes?.(chunk.size);
      resolve(etag);
    };

    xhr.onerror = () => {
      cleanup();
      reject(
        new ApiError(
          0,
          "Сетевая ошибка при прямой загрузке части файла в хранилище",
          "NETWORK_ERROR",
        ),
      );
    };

    xhr.onabort = () => {
      cleanup();
      reject(createAbortError());
    };

    xhr.send(chunk);
  });
}

async function abortMultipartBestEffort(
  cameraId: string,
  uploadId: string,
): Promise<void> {
  try {
    await abortMultipartUpload(cameraId, uploadId);
  } catch {
    // Best-effort cleanup so failed/aborted uploads don't block reporting the original error.
  }
}

export async function uploadFileMultipart(
  cameraId: string,
  file: File,
  options: UploadFileMultipartOptions = {},
): Promise<AcceptedVideoItem> {
  const { onProgress, signal } = options;
  const concurrency = Math.max(
    1,
    Math.floor(options.concurrency ?? DEFAULT_CONCURRENCY),
  );

  if (signal?.aborted) {
    throw createAbortError();
  }

  const init = await initMultipartUpload(
    cameraId,
    {
      filename: file.name,
      size_bytes: file.size,
      content_type: file.type || "video/mp4",
    },
    signal,
  );

  const uploadId = init.upload_id;
  const totalBytes = file.size;

  try {
    if (init.parts.length === 0) {
      throw new ApiError(
        500,
        "Сервер не вернул ссылки для загрузки частей файла",
        "EMPTY_MULTIPART_PARTS",
      );
    }

    const loadedByPart = new Map<number, number>();
    const completedParts: MultipartCompletedPart[] = [];

    const emitProgress = () => {
      if (!onProgress) return;
      let loadedBytes = 0;
      for (const value of loadedByPart.values()) {
        loadedBytes += value;
      }
      const clampedLoaded = Math.min(loadedBytes, totalBytes);
      const percent =
        totalBytes > 0
          ? Math.min(100, Math.round((clampedLoaded / totalBytes) * 100))
          : 100;
      onProgress({
        loadedBytes: clampedLoaded,
        totalBytes,
        percent,
      });
    };

    const batchController = new AbortController();
    const forwardAbort = () => batchController.abort();

    if (signal) {
      if (signal.aborted) {
        batchController.abort();
      } else {
        signal.addEventListener("abort", forwardAbort, { once: true });
      }
    }

    let nextIndex = 0;
    let firstError: unknown = null;

    const runWorker = async () => {
      while (true) {
        if (batchController.signal.aborted) {
          return;
        }
        const index = nextIndex;
        nextIndex += 1;
        if (index >= init.parts.length) {
          return;
        }

        const part = init.parts[index];
        const start = (part.part_number - 1) * init.part_size;
        const end = Math.min(start + init.part_size, file.size);
        const chunk = file.slice(start, end);

        try {
          const etag = await uploadPartWithProgress(
            part.url,
            chunk,
            (loaded) => {
              loadedByPart.set(part.part_number, loaded);
              emitProgress();
            },
            batchController.signal,
          );
          completedParts.push({ part_number: part.part_number, etag });
        } catch (err) {
          if (firstError === null) {
            firstError = err;
            batchController.abort();
          }
          return;
        }
      }
    };

    const workerCount = Math.min(concurrency, init.parts.length);
    try {
      await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
    } finally {
      signal?.removeEventListener("abort", forwardAbort);
    }

    if (signal?.aborted) {
      throw createAbortError();
    }

    if (firstError !== null) {
      throw firstError;
    }

    completedParts.sort((a, b) => a.part_number - b.part_number);

    const accepted = await completeMultipartUpload(
      cameraId,
      {
        upload_id: uploadId,
        parts: completedParts,
      },
      signal,
    );

    onProgress?.({
      loadedBytes: totalBytes,
      totalBytes,
      percent: 100,
    });

    return accepted;
  } catch (err) {
    await abortMultipartBestEffort(cameraId, uploadId);
    if (signal?.aborted || isAbortError(err)) {
      throw createAbortError();
    }
    throw err;
  }
}
