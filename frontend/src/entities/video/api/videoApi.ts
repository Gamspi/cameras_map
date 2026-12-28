import { apiRequest } from "@shared/api";
import type {
  VideoDetailResponse,
  VideoFiltersResponse,
  VideoListResponse,
  VideoQueryParams,
} from "../model/types";

export function fetchVideos(
  params: VideoQueryParams = {},
  signal?: AbortSignal,
): Promise<VideoListResponse> {
  return apiRequest<VideoListResponse>("/videos", {
    query: {
      camera_uuid: params.camera_uuid,
      q: params.q,
      date_from: params.date_from,
      date_to: params.date_to,
      duration_from: params.duration_from,
      duration_to: params.duration_to,
      time_of_day: params.time_of_day,
      tracing_status: params.tracing_status,
      author_id: params.author_id,
      author: params.author,
      sort: params.sort,
      offset: params.offset,
      limit: params.limit,
    },
    signal,
  });
}

export function fetchVideo(
  id: number,
  signal?: AbortSignal,
): Promise<VideoDetailResponse> {
  return apiRequest<VideoDetailResponse>(`/videos/${id}`, { signal });
}

export function fetchVideoFilters(
  signal?: AbortSignal,
): Promise<VideoFiltersResponse> {
  return apiRequest<VideoFiltersResponse>("/filters/videos", { signal });
}
