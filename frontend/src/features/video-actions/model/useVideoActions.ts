import { useCallback, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@shared/api";
import { analysisKeys } from "@entities/analysis";
import { cameraKeys } from "@entities/camera";
import { userKeys } from "@entities/user";
import { videoKeys } from "@entities/video";
import { deleteVideo, getVideoDownloadUrl } from "../api/videoActions";

function triggerBrowserDownload(url: string, filename: string): void {
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export interface UseDownloadVideoOptions {
  onError?: (message: string) => void;
}

export function useDownloadVideo(options: UseDownloadVideoOptions = {}) {
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const onErrorRef = useRef(options.onError);
  onErrorRef.current = options.onError;

  const downloadVideo = useCallback(
    async (videoId: number, fallbackFilename?: string): Promise<boolean> => {
      setDownloadingId(videoId);
      setError(null);
      try {
        const data = await getVideoDownloadUrl(videoId);
        triggerBrowserDownload(data.url, data.filename || fallbackFilename || `video-${videoId}.mp4`);
        return true;
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.detail
            : "Не удалось получить ссылку для скачивания";
        setError(message);
        onErrorRef.current?.(message);
        return false;
      } finally {
        setDownloadingId((current) => (current === videoId ? null : current));
      }
    },
    [],
  );

  const clearError = useCallback(() => setError(null), []);

  return {
    downloadVideo,
    isDownloading: downloadingId !== null,
    downloadingId,
    error,
    clearError,
  };
}

export interface UseDeleteVideoMutationOptions {
  onDeleted?: (videoId: number) => void;
}

export function useDeleteVideoMutation(options: UseDeleteVideoMutationOptions = {}) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (videoId: number) => deleteVideo(videoId),
    onSuccess: async (_data, videoId) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: videoKeys.all }),
        queryClient.invalidateQueries({ queryKey: cameraKeys.all }),
        queryClient.invalidateQueries({ queryKey: analysisKeys.all }),
        queryClient.invalidateQueries({ queryKey: userKeys.all }),
      ]);
      options.onDeleted?.(videoId);
    },
  });
}
