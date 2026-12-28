import { apiRequest } from "@shared/api";
import type { VideoDownloadResponse } from "@entities/video";

export function getVideoDownloadUrl(
  videoId: number,
  signal?: AbortSignal,
): Promise<VideoDownloadResponse> {
  return apiRequest<VideoDownloadResponse>(`/videos/${videoId}/download`, {
    signal,
  });
}

export function deleteVideo(videoId: number): Promise<void> {
  return apiRequest<void>(`/videos/${videoId}`, {
    method: "DELETE",
  });
}
